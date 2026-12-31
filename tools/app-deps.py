#!/usr/bin/env python3
"""Resolve a project's dependency locks using local Git objects and a verified cache.

Locations are optional hints, never the identity. Never fetch, execute repository
code, or trust a Git checkout's working files. psidk checks the Files directory
CID before any new bytes enter the shared cache. The output stays thin.
"""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import tempfile

MOUNT = re.compile(
    r"(?:deps|inputs|libraries)/[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\+[1-9][0-9]{0,2})?"
    r"|ui/(?:vendor|common|psio|shared)|tests/(?:vendor|psio)|rust/vectors"
)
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


# A platform holds every library of Psibase an app links, and abi.json, which
# lists them: the library or the macro module of a crate named psibase,
# psibase_*, psio or psio_*, or event_wire. The SDK holds the same rule
# (ide/platform.mjs) and is the one that checks the bytes.
PLATFORM_CRATE = r"(?:(?:psibase|psio)(?:_[a-z0-9]+)*|event_wire)"
PLATFORM_LIBRARY = re.compile(r"lib(" + PLATFORM_CRATE + r")(?:-[0-9a-f]{16})?\.rlib"
                              r"|(" + PLATFORM_CRATE + r")-[0-9a-f]{16}\.wasm")
PLATFORM_LIMIT = 24


def platform_library(name):
    found = PLATFORM_LIBRARY.fullmatch(name)
    return bool(found) and not (found[1] or found[2]).endswith("_workspace_hack")


PLATFORM_PROFILES = {"pside-cargo", "pside-units"}


def read_platform(lock):
    require(lock.is_file() and not lock.is_symlink(), f"Missing platform lock: {lock}")
    require(lock.stat().st_size <= 4096, f"Oversized platform lock: {lock}")
    raw = lock.read_bytes()
    require(b"\\" not in raw and raw.count(b":") == 3, f"Invalid platform lock: {lock}")
    pin = json.loads(raw)
    require(isinstance(pin, dict) and set(pin) == {"format", "handle", "abi"}
            and type(pin["format"]) is int and pin["format"] == 1
            and isinstance(pin["handle"], str) and CID.fullmatch(pin["handle"])
            and isinstance(pin["abi"], str) and re.fullmatch("[0-9a-f]{64}", pin["abi"]),
            f"Invalid platform lock: {lock}")
    return pin


def platform_location(pin, dependency_cache, source):
    # Check presence before the build can fetch anything. Only the SDK verifies
    # the Files directory CID and link ABI, on the actual bytes it consumes.
    installed = dependency_cache / "platforms-v1" / pin["handle"]
    present = installed.exists() or installed.is_symlink()
    folder = installed if present else source / pin["handle"]
    require(folder.is_dir() and not folder.is_symlink(),
            f"Missing platform {pin['handle']}. Supply a folder of CIDs with --platform-source "
            "or preload PSIDK_DEPENDENCY_CACHE")
    names = {p.name for p in folder.iterdir()}
    libraries = names - {"abi.json"}
    require("abi.json" in names and 1 <= len(libraries) <= PLATFORM_LIMIT
            and all(platform_library(name) for name in libraries)
            and all(not p.is_symlink() and p.is_file() and p.stat().st_size
                    for p in folder.iterdir()), f"Invalid platform folder: {folder}")
    return present


def sdk_projects(src):
    # Only real projects, never sources supplied by a dependency.
    scope = re.compile(r"(?:(?:ui/examples|(?:ui/)?templates)/[A-Za-z0-9_-]+/)?pside[.]lock")
    for lock in sorted(src.rglob("pside.lock")):
        if scope.fullmatch(lock.relative_to(src).as_posix()):
            yield lock


def platform_locks(src):
    for own in sdk_projects(src):
        if json.loads(own.read_bytes()).get("profile") in PLATFORM_PROFILES:
            yield own.with_name("platform.lock")


def reject_embedded_platform(src):
    for file in src.rglob("*"):
        require(not platform_library(file.name), f"Platform libraries must stay in the cache: {file}")


def sdk_locks(psidk):
    """The lock of each compiler profile, as the installed SDK has it:
    what `psidk lock` writes in a project of that profile."""
    kit = Path(psidk).resolve().parent
    units = sorted(kit.glob("profiles/*/ide/units/network/sdk/units.lock"))
    require(len(units) == 1, f"Expected one units profile in the SDK at {kit}")
    found = {"pside-" + path.stem: path for path in sorted(kit.glob("ide/sdk/*.lock"))}
    found["pside-units"] = units[0]
    require(PLATFORM_PROFILES <= set(found), "A profile that links a platform has no SDK lock")
    locks = {}
    for profile, path in found.items():
        require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 4096,
                f"Missing SDK lock: {path}")
        locks[profile] = path.read_bytes()
        require(json.loads(locks[profile]).get("profile") == profile, f"Unexpected SDK lock: {path}")
    return locks


def selected_files(src, raw, sdk):
    """What Psinet selects in each project: the SDK that is installed, and
    in one that links a platform, its platform. An app's own locks say what
    it is built with alone; the network names both for a build of its own."""
    files = {}
    for own in sdk_projects(src):
        profile = json.loads(own.read_bytes()).get("profile")
        require(profile in sdk, f"The installed SDK has no profile {profile}: {own}")
        files[own] = sdk[profile]
        if profile in PLATFORM_PROFILES:
            files[own.with_name("platform.lock")] = raw
    return files


def starter_snapshot(root, selected=None):
    # Match PsiDE files.mjs: JS string ordering and compact UTF-8 JSON.
    files = {p.relative_to(root).as_posix(): sha256(p.read_bytes()).hexdigest()
             for p in root.rglob("*") if p.is_file()}
    for name, data in (selected or {}).items():
        files[name] = sha256(data).hexdigest()
    names = sorted(files, key=lambda key: key.encode("utf-16-be"))
    rows = [[name, files[name]] for name in names]
    data = json.dumps(rows, separators=(",", ":"), ensure_ascii=False).encode()
    return names, sha256(data).hexdigest()


def starter_changes(src, selected):
    # Never leave a different offline snapshot under the original Git commit.
    changes = {}
    for own in sdk_projects(src):
        folder = own.parent
        staged = {path.name: data for path, data in selected.items() if path.parent == folder}
        if all((folder/name).is_file() and (folder/name).read_bytes() == data for name, data in staged.items()):
            continue
        parent = folder.parent
        if folder == src:
            continue
        if parent != src/"ui/examples":
            index = parent/(folder.name+".json")
            if not all((folder/name).exists() for name in staged) and index.is_file():
                changes[index] = starter_snapshot(folder, staged)[0]
            continue
        index = parent/"index.json"
        if not index.is_file():
            continue
        catalog = changes.setdefault(index, json.loads(index.read_bytes()))
        matches = [item for item in catalog if item["folder"] == folder.name]
        require(len(matches) == 1, f"Missing or duplicate starter: {folder.name}")
        item = matches[0]
        files, before = starter_snapshot(folder)
        require(sorted(item["files"]) == sorted(files) and
                item.get("source", {}).get("fingerprint") == before,
                f"Stale starter catalog: {folder.name}")
        files, after = starter_snapshot(folder, staged)
        item["files"] = files
        item["source"] = {"fingerprint": after}
    return changes


def stage_platform(src, dest, selection, sdk):
    """Select Psinet's platform and SDK in a private copy. Never edit an app checkout."""
    reject_embedded_platform(src)
    selected = selected_files(src, selection.read_bytes(), sdk)
    if not selected:
        return src
    read_platform(selection)
    for lock in platform_locks(src):
        if lock.exists():
            read_platform(lock)
    if all(path.is_file() and path.read_bytes() == data for path, data in selected.items()):
        return src
    patches = starter_changes(src, selected)
    shutil.copytree(src, dest)
    for index, body in patches.items():
        (dest / index.relative_to(src)).write_text(json.dumps(body, indent=2, ensure_ascii=False) + "\n")
    for path, data in selected.items():
        (dest / path.relative_to(src)).write_bytes(data)
    return dest


def check_platform_output(src, output, selection, sdk):
    # Receipt replay uses the same selection, including the editor's nested
    # Cargo examples, without relying on a populated cache.
    reject_embedded_platform(output)
    selected = selected_files(src, selection.read_bytes(), sdk)
    for path, data in selected.items():
        built = output / path.relative_to(src)
        if path.name == "platform.lock":
            require(read_platform(built) == read_platform(selection) and built.read_bytes() == data,
                    f"Stale platform: {built}")
        else:
            require(built.is_file() and built.read_bytes() == data, f"Stale SDK lock: {built}")
    for index, body in starter_changes(src, selected).items():
        built = output / index.relative_to(src)
        require(json.loads(built.read_bytes()) == body, f"Stale hosted catalog: {built}")


def read_tester(lock):
    require(lock.is_file() and not lock.is_symlink(), f"Missing tester lock: {lock}")
    require(lock.stat().st_size <= 4096, f"Oversized tester lock: {lock}")
    raw = lock.read_bytes()
    require(b"\\" not in raw and raw.count(b":") == 2, f"Invalid tester lock: {lock}")
    pin = json.loads(raw)
    require(isinstance(pin, dict) and set(pin) == {"format", "handle"}
            and type(pin["format"]) is int and pin["format"] == 1
            and isinstance(pin["handle"], str) and CID.fullmatch(pin["handle"]),
            f"Invalid tester lock: {lock}")
    return pin


def tester_locks(src):
    """Where a tester.lock belongs: beside a project whose suite has Rust
    tests of a chain. The project itself, never one nested in it."""
    suite = src / "tests/suite.json"
    if suite.is_file() and not suite.is_symlink() and "rustTests" in json.loads(suite.read_bytes()):
        yield src / "tester.lock"


def stage_tester(src, output, selection):
    """Select Psinet's tester in the private copy: the tester and the packages
    of the pin, whatever tester an app names for a build of its own."""
    raw = selection.read_bytes()
    for lock in tester_locks(src):
        read_tester(selection)
        (output / lock.relative_to(src)).write_bytes(raw)


def check_tester_output(src, output, selection):
    for lock in tester_locks(src):
        built = output / lock.relative_to(src)
        require(built.is_file() and not built.is_symlink() and built.read_bytes() == selection.read_bytes(),
                f"Stale tester: {built}")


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
        require(not (root / mount).exists(), f"Expected a thin checkout, found {mount}")
        if (pool / cid).exists():
            continue
        old = cache / cid
        if old.is_symlink() or old.exists():
            plain_tree(old)
            shutil.copytree(old, pool / cid)
        else:
            checkout(top, mount, pin, pool / cid)
            new.append(cid)
    return new


def audit_services(src, pool, targets, temp):
    # Cargo's path traversal needs a mounted tree. Use the exact throwaway
    # inputs just verified by psidk, never the SDK's private cache format.
    check = runpy.run_path(str(Path(__file__).with_name("check-rust-services.py")))["check"]
    if not targets:
        check([src])
        return
    graph = temp / "audit"
    shutil.copytree(src, graph)
    for mount, cid in targets.items():
        shutil.copytree(pool / cid, graph / mount)
    check([graph])


def resolve(top, src, cache, dest, psidk, selection=None, platform_source=None, tester=None):
    plain_tree(src)
    require(not dest.exists() and not dest.is_symlink(), "Output already exists")
    for path in (dest, cache):
        require(not path.resolve().is_relative_to(src.resolve()), "Output inside project")
    require(not cache.is_symlink(), "Cache may not be a symbolic link")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        pool, output = Path(temp) / "pool", Path(temp) / "out"
        env = dict(os.environ)
        if selection is not None:
            sdk = sdk_locks(psidk)
            src = stage_platform(src, Path(temp) / "input", selection, sdk)
            guest = next(platform_locks(src), None)
            if guest is not None:
                dependency_cache = Path(env.setdefault(
                    "PSIDK_DEPENDENCY_CACHE", str(top / "out/sdk-work/dependency-cache")))
                source = platform_source or cache
                pin = read_platform(selection)
                if not platform_location(pin, dependency_cache, source):
                    subprocess.run([psidk, "platform", "install", guest.parent, "--source", source],
                                   env=env, check=True)
                    require(platform_location(pin, dependency_cache, source),
                            "SDK did not install the selected platform")
        pool.mkdir()
        targets = {}
        fresh = []
        for lock in locks(src):
            entries = json.loads(lock.read_text()).get("packages", {})
            fresh.extend(stage(top, lock.parent, cache, pool))
            for mount, pin in entries.items():
                targets[lock.parent.relative_to(src) / mount] = pin["handle"]
        if targets:
            subprocess.run([psidk, "deps", "fetch", src, "--source", pool],
                           check=True, env=env)
        if selection is not None:
            audit_services(src, pool, targets, Path(temp))
        shutil.copytree(src, output)
        if selection is not None:
            check_platform_output(src, output, selection, sdk)
        if tester is not None:
            stage_tester(src, output, tester)
        output.rename(dest)
    return len(fresh)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--top", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--cache", required=True, type=Path, help="optional preloaded provider mirror (read-only)")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--psidk", required=True, type=Path)
    parser.add_argument("--platform-lock", type=Path, help="Psinet platform for staged Cargo and units projects")
    parser.add_argument("--platform-source", type=Path, help="offline directory of platform folders keyed by CID")
    parser.add_argument("--tester-lock", type=Path, help="Psinet tester for a staged project with Rust tests of a chain")
    args = parser.parse_args()
    count = resolve(args.top, args.project, args.cache, args.out, args.psidk,
                    args.platform_lock, args.platform_source, args.tester_lock)
    print(f"Resolved {args.project.name}, {count} packages from local commits")


if __name__ == "__main__":
    main()
