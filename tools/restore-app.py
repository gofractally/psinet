#!/usr/bin/env python3
"""Reconstruct a psidk release from a Files directory and an independently trusted inventory.

Keep the inventory outside STORED_DIR. That directory uses Files' stored names
and bytes, including .br suffixes. NEW_DIR must be absent. Run psidk verify
on NEW_DIR separately. This command does not authenticate the inventory.
"""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile

MIB = 1 << 20
DIR = os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY
FIELDS = {"path", "size", "sha256", "storedPath", "storedSize", "storedSha256"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "Duplicate JSON member")
    return obj


def check_path(name, seen):
    # PsiSDK's portable release names and Files' case / .br alias rules.
    require(type(name) is str and len(name) <= 512, "Invalid inventory path")
    parts = name.split("/")
    require(len(parts) <= 13, "Path too deep")
    for i, part in enumerate(parts, 1):
        lower = part.lower()
        require(re.fullmatch(r"[A-Za-z0-9_@+.~ -]{1,255}", part)
                and part == part.strip() and not part.startswith(".")
                and not part.endswith(".") and lower not in {"node_modules", "target", "__proto__"}
                and not lower.removesuffix(".br").endswith((".key", ".pem", ".p12", ".pfx")),
                "Invalid inventory path")
        directory = i < len(parts)
        require(not (directory and lower.endswith(".br")), "Invalid folder ending")
        prefix = "/".join(parts[:i])
        key = prefix.lower().removesuffix(".br")
        spelling = prefix + ("/" if directory else "")
        if key in seen:
            require(directory and spelling == seen[key], "Duplicate or ambiguous path")
        seen[key] = spelling


def inventory(path):
    path = Path(path)
    with directory(path.parent) as parent:
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
    with os.fdopen(fd, "rb") as f:
        require(stat.S_ISREG(os.fstat(fd).st_mode), "Expected a regular inventory file")
        raw = f.read(8 * MIB + 1)
    require(len(raw) <= 8 * MIB, "Oversized inventory")
    doc = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    require(type(doc) is dict and doc.keys() == {"format", "files"}
            and type(doc["format"]) is int and doc["format"] == 1, "Expected inventory format 1")
    files = doc["files"]
    require(type(files) is list and 1 <= len(files) <= 4096, "Invalid file count")
    for row in files:
        require(type(row) is dict and row.keys() == FIELDS, "Invalid inventory entry")
    for path_key, size_key, hash_key in (("path", "size", "sha256"),
                                        ("storedPath", "storedSize", "storedSha256")):
        seen = {}
        ordinary, sdk = 64 * MIB, 1024 * MIB
        for row in files:
            name, size, digest = row[path_key], row[size_key], row[hash_key]
            check_path(name, seen)
            require(type(digest) is str and re.fullmatch("[a-f0-9]{64}", digest), "Invalid hash")
            require(type(size) is int and 0 <= size <= 128 * MIB, "Invalid file size")
            if name.startswith(("site/sdk/", "site/units/sdk/")):
                sdk -= size
            else:
                ordinary -= size
            require(min(ordinary, sdk) >= 0, "App exceeds SDK byte limits")
    for row in files:
        name, stored = row["path"], row["storedPath"]
        if name in {"source/pside.lock", "source/app.toml"}:
            limit = 4096 if name.endswith(".lock") else 256 * 1024
            require(row["size"] <= limit, "Oversized " + name)
        if stored == name:
            require(row["size"] == row["storedSize"] and row["sha256"] == row["storedSha256"],
                    "Raw file metadata differs")
        else:
            require(stored == name + ".br" and not name.lower().endswith(".br"),
                    "Unexpected stored path")
    return files


@contextlib.contextmanager
def directory(path, root=None, create=False):
    # Anchor every operation to directory descriptors, even above the app.
    fd = os.open(".", DIR) if root is None else os.dup(root)
    try:
        for part in Path(path).parts:
            if create:
                with contextlib.suppress(FileExistsError):
                    os.mkdir(part, 0o700, dir_fd=fd)
            child = os.open(part, DIR, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def check_tree(fd, expected):
    # Reject unlisted files, empty directories, links and special files.
    with os.scandir(fd) as entries:
        for entry in entries:
            require(entry.name in expected, "Unexpected stored entry")
            sub = expected.pop(entry.name)
            if sub:
                with directory(entry.name, fd) as child:
                    check_tree(child, sub)
            else:
                require(entry.is_file(follow_symlinks=False), "Expected a regular stored file")
    require(not expected, "Missing stored entry")


def copy_checked(src, dest, size, digest, name):
    h = hashlib.sha256()
    remaining = size
    while data := src.read(min(65536, remaining + 1)):
        remaining -= len(data)
        require(remaining >= 0, "Excess bytes in " + name)
        h.update(data)
        dest.write(data)
    require(remaining == 0 and h.hexdigest() == digest, "Size or SHA-256 mismatch in " + name)


def read_entry(root, row, output):
    name = row["storedPath"]
    path = Path(name)
    with directory(path.parent, root) as parent:
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
    with os.fdopen(fd, "rb") as src, contextlib.ExitStack() as stack:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_size == row["storedSize"],
                "Wrong stored file type or length for " + name)
        if name == row["path"]:
            copy_checked(src, output, row["size"], row["sha256"], name)
            return
        # Decode only a private, already verified copy. Read at most the
        # promised original length plus one byte, even for hostile streams.
        stored = stack.enter_context(tempfile.TemporaryFile())
        copy_checked(src, stored, row["storedSize"], row["storedSha256"], name)
        stored.seek(0)
        with subprocess.Popen(["brotli", "-d", "-c"], stdin=stored, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as decoder:
            try:
                copy_checked(decoder.stdout, output, row["size"], row["sha256"], row["path"])
            except BaseException:
                decoder.kill()
                raise
            require(decoder.wait() == 0, "Invalid Brotli stream in " + name)


def restore(manifest, source, dest):
    files = inventory(manifest)
    expected = {}
    for row in files:
        node = expected
        for part in row["storedPath"].split("/"):
            node = node.setdefault(part, {})
    dest = Path(dest)
    require(dest.name not in {"", ".", ".."}, "Expected a fresh destination")
    with directory(source) as src, directory(dest.parent) as parent:
        require(not dest.resolve().is_relative_to(Path(source).resolve()),
                "Keep the restored directory outside the stored tree")
        try:
            os.stat(dest.name, dir_fd=parent, follow_symlinks=False)
        except FileNotFoundError:
            pass
        else:
            raise ValueError("Destination already exists")
        check_tree(src, expected)
        # All input bytes must pass verification before NEW_DIR is created.
        with tempfile.TemporaryFile() as spool:
            for row in files:
                read_entry(src, row, spool)
            spool.seek(0)
            os.mkdir(dest.name, 0o700, dir_fd=parent)
            with directory(dest.name, parent) as target:
                try:
                    for row in files:
                        path = Path(row["path"])
                        with directory(path.parent, target, create=True) as folder:
                            fd = os.open(path.name, os.O_WRONLY | os.O_CREAT | os.O_EXCL |
                                         os.O_NOFOLLOW, 0o600, dir_fd=folder)
                        with os.fdopen(fd, "wb") as out:
                            remaining = row["size"]
                            while remaining:
                                data = spool.read(min(65536, remaining))
                                require(data, "Short read from scratch file")
                                out.write(data)
                                remaining -= len(data)
                except BaseException:
                    if os.path.samestat(os.fstat(target), os.stat(dest.name, dir_fd=parent,
                                                                  follow_symlinks=False)):
                        shutil.rmtree(dest.name, dir_fd=parent)
                    raise
    return len(files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("manifest", "stored_dir", "new_dir"):
        parser.add_argument(arg)
    args = parser.parse_args()
    try:
        count = restore(args.manifest, args.stored_dir, args.new_dir)
    except (ValueError, OSError, RecursionError) as e:
        parser.exit(1, f"restore-app: {e}\n")
    print(f"Restored {count} files to {args.new_dir}")
