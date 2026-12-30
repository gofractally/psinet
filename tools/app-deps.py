#!/usr/bin/env python3
"""Resolve a project's dependency locks using local Git objects and a verified cache.

Locations are optional hints, never the identity. Never fetch, execute repository
code, or trust a Git checkout's working files. psidk checks the Files directory
CID before any new bytes enter the shared cache. The output is a fresh folder.
"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

MOUNT = re.compile(r"(?:deps|inputs|libraries)/[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\+[1-9][0-9]{0,2})?")
CID = re.compile(r"bafybei[a-z2-7]{52}")
LOCATION = re.compile(r"https://github\.com/gofractally/([a-z0-9][a-z0-9-]*)/tree/([0-9a-f]{40})/(.+)")
LIMIT = 64 << 20


def require(ok, error):
    if not ok:
        raise ValueError(error)


def plain_tree(root):
    require(root.is_dir() and not root.is_symlink(), f"Not a plain directory: {root}")
    for file in root.rglob("*"):
        require(not file.is_symlink() and (file.is_dir() or file.is_file()),
                f"Unsupported file: {file}")


def locations(mount, pin):
    for location in pin.get("locations", []):
        hint = LOCATION.fullmatch(location)
        if not hint:
            continue
        name, revision, path = hint.groups()
        if path != mount or revision != pin.get("revision"):
            continue
        yield name, revision


def git_env():
    env = dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_ALLOW_PROTOCOL="")
    for key in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY"):
        env.pop(key, None)
    return env


def available(repo, revision):
    if repo.is_symlink() or not (repo / ".git").exists():
        return False
    result = subprocess.run(["git", "--no-replace-objects", "-C", repo, "cat-file", "-t", revision],
                            capture_output=True, env=git_env())
    return result.returncode == 0 and result.stdout.strip() == b"commit"


def locks(src):
    # Never follow an extra lock inside an imported provider.
    scope = re.compile(
        r"(?:(?:providers|(?:ui/examples|(?:ui/)?templates)/[A-Za-z0-9_-]+)/)?dependencies[.]lock"
    )
    return [p for p in sorted(src.rglob("dependencies.lock"))
            if scope.fullmatch(p.relative_to(src).as_posix())]


def missing(top, projects, cache, links):
    """Plan exact object fetches, without contacting any remote."""
    selected = set()
    present = {}
    for src in projects:
        for lock in locks(src):
            for mount, pin in packages(lock.parent).items():
                if (lock.parent / mount).exists() or (cache / pin["handle"]).is_dir():
                    continue  # verified again during restore
                choices = []
                for name, revision in locations(mount, pin):
                    if name != "psinet" and f"apps/{name}" not in links:
                        continue
                    repo = top if name == "psinet" else top / "apps" / name
                    require(not repo.is_symlink(), f"Invalid mirror {repo}")
                    pair = (repo, revision)
                    if pair not in present:
                        present[pair] = available(*pair)
                    if present[pair]:
                        break
                    choices.append(pair)
                else:
                    require(choices, f"No pinned source for {mount} in {lock}")
                    selected.add(choices[0])
    return sorted(selected)


def checkout(top, mount, pin, out):
    """Read exact files from the committed tree, ignoring attributes and filters."""
    problems = []
    for name, revision in locations(mount, pin):
        repo = top if name == "psinet" else top / "apps" / name
        if repo.is_symlink() or not (repo / ".git").exists():
            problems.append(f"missing mirror for {name}")
            continue
        git = ["git", "--no-replace-objects", "-C", str(repo)]
        env = git_env()
        entries = subprocess.run([*git, "ls-tree", "-rzl", revision, "--", mount],
                                 capture_output=True, env=env)
        if entries.returncode or not entries.stdout:
            problems.append(f"missing {name}@{revision}/{mount}")
            continue
        rows = []
        size = 0
        for record in entries.stdout.rstrip(b"\0").split(b"\0"):
            raw, filename = record.split(b"\t", 1)
            mode, kind, blob, length = raw.split()
            require(kind == b"blob" and mode in (b"100644", b"100755"), "Invalid Git entry")
            rel = Path(filename.decode("utf-8")).relative_to(mount)
            require(rel.parts and not any(x in (".", "..") or x.lower() == ".git" or "\\" in x
                                          for x in rel.parts), f"Invalid file name {rel}")
            size += int(length)
            require(size <= LIMIT and len(rows) < 32768, f"Oversized package {mount}")
            rows.append((blob, int(length), out / rel))
        batch = subprocess.run([*git, "cat-file", "--batch"], check=True, env=env,
                               input=b"".join(b + b"\n" for b, _, _ in rows),
                               stdout=subprocess.PIPE).stdout
        cursor = 0
        for blob, length, target in rows:
            header = blob + b" blob " + str(length).encode() + b"\n"
            require(batch.startswith(header, cursor), "Wrong Git object")
            cursor += len(header)
            end = cursor + length
            require(batch[end:end+1] == b"\n", "Short Git read")
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as f:
                f.write(memoryview(batch)[cursor:end])
            cursor = end + 1
        require(cursor == len(batch), "Unexpected Git output")
        return
    raise ValueError(f"Cannot find {mount} ({pin['handle']}) in cache or mirrors. " +
                     "; ".join(problems))


def packages(root):
    pins = json.loads((root / "dependencies.lock").read_text()).get("packages", {})
    require(isinstance(pins, dict) and len(pins) <= 1024, "Invalid packages")
    for mount, pin in pins.items():
        cid = pin["handle"]
        require(MOUNT.fullmatch(mount) and CID.fullmatch(cid), f"Invalid dependency {mount}")
    return pins


def stage(top, root, cache, pool):
    new = []
    for mount, pin in packages(root).items():
        cid = pin["handle"]
        if (root / mount).exists() or (pool / cid).exists():
            continue  # the SDK also verifies embedded packages
        old = cache / cid
        if old.is_symlink() or old.exists():
            plain_tree(old)
            shutil.copytree(old, pool / cid)
        else:
            checkout(top, mount, pin, pool / cid)
            new.append(cid)
    return new


def resolve(top, src, cache, dest, psidk):
    plain_tree(src)
    require(not dest.exists() and not dest.is_symlink(), "Output already exists")
    for path in (dest, cache):
        require(not path.resolve().is_relative_to(src.resolve()), "Output inside project")
    cache.mkdir(parents=True, exist_ok=True)
    require(not cache.is_symlink(), "Cache may not be a symbolic link")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        pool, output = Path(temp) / "pool", Path(temp) / "out"
        pool.mkdir()
        targets = {}
        fresh = []
        for lock in locks(src):
            entries = json.loads(lock.read_text()).get("packages", {})
            fresh.extend(stage(top, lock.parent, cache, pool))
            for mount, pin in entries.items():
                targets[lock.parent.relative_to(src) / mount] = pin["handle"]
        if not targets:
            shutil.copytree(src, output)
        else:
            subprocess.run([psidk, "deps", "fetch", src, "--source", pool, "--out", output],
                           check=True)
        for original in src.rglob("*"):
            if not original.is_file():
                continue
            rel = original.relative_to(src)
            path = output / rel
            if not path.exists() and original.name == ".gitignore":
                path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(original, path)
            require(path.is_file() and path.read_bytes() == original.read_bytes(),
                    f"Changed source file {rel} during dependency restore")
        for target, cid in targets.items():
            require((output / target).is_dir(), f"Unresolved mount {target} at {cid}")
        for cid in fresh:
            with tempfile.TemporaryDirectory(dir=cache) as part:
                staged = Path(part) / cid
                shutil.copytree(pool / cid, staged)
                if not (cache / cid).exists():
                    try:
                        staged.rename(cache / cid)
                    except OSError:
                        if not (cache / cid).is_dir():
                            raise
        output.rename(dest)
    return len(fresh)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--top", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--psidk", required=True, type=Path)
    args = parser.parse_args()
    count = resolve(args.top, args.project, args.cache, args.out, args.psidk)
    print(f"Resolved {args.project.name}, {count} new packages from local commits")


if __name__ == "__main__":
    main()
