#!/usr/bin/env python3
"""The tester of the pin, for the Rust tests of the apps.

A chain case of an app runs on Psibase's own tester, built for a page, with
the pin's own packages. The SDK takes all of it as one folder named by its
content; tester.lock at the root holds that name, and the SDK checks every
byte it reads against it.

  psitestw.wasm   the tester of the pin (a file psinet.lock names)
  index.json      the pin's package index, cut down to the packages below
  <Name>.psi      XDefault and TestDefault, each package a suite names before
                  the app's own, and everything those depend on. A name the
                  pin has no package of is one of psinet's own (out/packages:
                  Fuel, the service that bills), so the folder is made after
                  psinet's own packages are built

The pin's packages are never the ones this checkout built: Psibase's build
gives other bytes on another machine, and the folder's name is of its bytes.
They are an archive psinet.lock names, tester-packages-<pin>.tar.gz: the
packages of one build of the pin, with their index. What the chain boots
from is another matter (tools/build.sh), and the build's receipt says both.

usage: tester.py make FOLDER    write the folder; `psidk tester lock FOLDER`
                                then prints the tester.lock of a new pin
       tester.py install        make it, hold its name to tester.lock, and
                                install it where the SDK looks
       tester.py inputs ARCHIVE SET
                                for a new pin: write that archive from SET,
                                a package set built from the pin (the folder
                                `build.sh --packages-from` takes). Psinet's
                                own packages are built first. The archive
                                names no owner and no time: the same set
                                gives the same bytes
"""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tarfile
import tempfile
import tomllib
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
# The packages psinet builds itself (tools/playground.py, network_packages).
OWN = OUT/"packages"
EVERY_CHAIN = ("XDefault", "TestDefault")
PACKAGE = re.compile(r"[A-Za-z][A-Za-z0-9-]{0,62}")
LIMIT = 255


def require(ok, message):
    if not ok:
        raise SystemExit("tester: " + message)


def pin():
    return tomllib.loads((ROOT/"psibase.lock").read_text())["pin"]["commit"]


def locked(prefix, suffix, commit):
    """The file of the pin psinet.lock names <prefix><pin><suffix>. Its name
    carries the pin it was built from, so a pin that moves without it is
    refused by name."""
    files = tomllib.loads((ROOT/"psinet.lock").read_text())["file"]
    found = [f for f in files if f["name"].startswith(prefix)]
    require(len(found) == 1, f"psinet.lock names one {prefix}<pin>{suffix}")
    require(found[0]["name"] == f"{prefix}{commit[:10]}{suffix}",
            f"psinet.lock names {found[0]['name']}, and the pin is {commit[:10]}: publish that file of the pin")
    return found[0]


def module(commit):
    """The tester psinet.lock names."""
    path = OUT/"fetched"/locked("psitestw-", ".wasm", commit)["name"]
    require(path.is_file() and not path.is_symlink(), f"missing {path}: run tools/fetch.sh")
    return path


def published(commit):
    """The folder of the pin's packages psinet.lock names, unpacked."""
    file = locked("tester-packages-", ".tar.gz", commit)
    folder = OUT/file["unpack"]
    require((folder/"index.json").is_file(), f"missing {folder}: run tools/fetch.sh")
    return file, folder


def suites():
    """The suite of each app the formula builds or offers."""
    formula = tomllib.loads((ROOT/"formula.toml").read_text())
    for app in formula["account"] + formula["catalog"]["account"]:
        if not app["source"].startswith("apps/"):
            continue
        # An app that is not checked out would silently name nothing, and the
        # folder would then depend on which checkouts happen to be there.
        require((ROOT/app["source"]/".git").exists(),
                f"{app['source']} is not checked out, and the tester's packages are read from every app's "
                f"suite: git submodule update --init {app['source']}")
        suite = ROOT/app["source"]/"tests/suite.json"
        if suite.is_file():
            yield suite, json.loads(suite.read_bytes())


def named():
    names = list(EVERY_CHAIN)
    for path, suite in suites():
        packages = suite.get("rustTests", {}).get("packages", [])
        require(isinstance(packages, list) and all(isinstance(n, str) and PACKAGE.fullmatch(n) for n in packages),
                f"invalid rustTests.packages in {path}")
        # The last one is the app's own, which its test builds.
        names += packages[:-1]
    return names


def own(name, commit):
    """The entry of a package the pin has none of and psinet builds itself:
    what the package says of itself, then its file, the file's sha256 and
    its handle, as the pin's index has them of the pin's own (the handle
    is what the pin's `psibase files id` says). A name the pin has a
    package of is never looked for here: an app's tests run on the base's
    Home and Supervisor, not on psinet's."""
    path = OWN/(name + ".psi")
    require(path.is_file() and not path.is_symlink(),
            f"a suite names {name}: the pin's packages here hold none of that name, and psinet has built none "
            f"({path})")
    with zipfile.ZipFile(path) as package:
        meta = json.loads(package.read("meta.json"))
    require(isinstance(meta, dict) and meta.get("name") == name and isinstance(meta.get("depends"), list),
            f"{path} does not say it is the package {name}")
    require(not {"file", "sha256", "ipfs"} & set(meta), f"unexpected meta.json in {path}")
    tool = OUT/"cache"/commit/"rust/release/psibase"
    require(tool.is_file(), f"missing {tool}: run tools/build.sh")
    said = subprocess.run([tool, "files", "id", path], check=True, stdout=subprocess.PIPE, text=True).stdout
    handle, _, of = said.rstrip("\n").partition("  ")
    require(len(handle) == 59 and of == str(path), f"`psibase files id` said of {path}: {said[:200]}")
    return {**meta, "file": name + ".psi", "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "ipfs": handle}


def held(packages, commit):
    """What a tester holds, of the packages an index.json in `packages`
    lists: the pin's in the index's order, then psinet's own by name."""
    index = json.loads((packages/"index.json").read_bytes())
    by_name = {}
    for entry in index:
        require(entry["name"] not in by_name, f"two packages named {entry['name']} in the index of {packages}")
        by_name[entry["name"]] = entry
    ours = {}
    want, todo = set(), named()
    while todo:
        name = todo.pop()
        if name in want:
            continue
        if name not in by_name:
            by_name[name] = ours[name] = own(name, commit)
        want.add(name)
        todo.extend(d["name"] for d in by_name[name]["depends"])
    require(len(want) <= LIMIT, f"{len(want)} packages: a tester folder holds {LIMIT} at most")
    theirs = [entry for entry in index if entry["name"] in want]
    for entry in theirs:
        require(PACKAGE.fullmatch(entry["file"].removesuffix(".psi")) and entry["file"].endswith(".psi"),
                f"unexpected package file {entry['file']}")
    return theirs, [ours[name] for name in sorted(ours)]


def index_of(entries):
    return json.dumps(entries, separators=(",", ":")).encode()


def make(folder, commit):
    file, packages = published(commit)
    theirs, ours = held(packages, commit)
    folder.mkdir()
    (folder/"index.json").write_bytes(index_of(theirs + ours))
    shutil.copyfile(module(commit), folder/"psitestw.wasm")
    for entry in theirs:
        shutil.copyfile(packages/entry["file"], folder/entry["file"])
    for entry in ours:
        shutil.copyfile(OWN/entry["file"], folder/entry["file"])
    return file, len(theirs), len(ours)


def inputs(archive, built, commit):
    packages = built/"share/psibase/packages"
    require((packages/"index.json").is_file() and (built/"BUILT-FROM").is_file(),
            f"{built} is no package set: it holds share/psibase/packages/index.json and BUILT-FROM")
    require(archive.name == f"tester-packages-{commit[:10]}.tar.gz",
            f"the archive of this pin is named tester-packages-{commit[:10]}.tar.gz")
    theirs, _ = held(packages, commit)
    members = [("index.json", index_of(theirs)), ("BUILT-FROM", (built/"BUILT-FROM").read_bytes())]
    for entry in theirs:
        data = (packages/entry["file"]).read_bytes()
        require(hashlib.sha256(data).hexdigest() == entry["sha256"],
                f"{packages/entry['file']} is not the file its index names")
        members.append((entry["file"], data))
    with open(archive, "xb") as file, gzip.GzipFile(filename="", mode="wb", fileobj=file, mtime=0) as packed, \
            tarfile.open(fileobj=packed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name, data in members:
            info = tarfile.TarInfo(name)
            info.size, info.mode = len(data), 0o644
            tar.addfile(info, io.BytesIO(data))
    return len(theirs)


def install(sdk):
    deps = runpy.run_path(str(ROOT/"tools/app-deps.py"))
    lock = deps["read_tester"](ROOT/"tester.lock")
    commit = pin()
    env = dict(os.environ, PSIDK_HOME=str(sdk.parent))
    with tempfile.TemporaryDirectory(dir=sdk.parent.parent) as scratch:
        made = Path(scratch)/"made"
        file, theirs, ours = make(made, commit)
        said = subprocess.run([sdk, "tester", "lock", made], env=env, check=True, stdout=subprocess.PIPE).stdout
        handle = json.loads(said)["handle"]
        require(handle == lock["handle"],
                f"tester.lock names {lock['handle']}, and the tester of the pin with these suites is {handle}: "
                "write tester.lock again (tools/tester.py make, then psidk tester lock)")
        made.rename(Path(scratch)/handle)
        subprocess.run([sdk, "tester", "install", ROOT, "--source", scratch], env=env, check=True)
    subprocess.run([sdk, "tester", "check", ROOT], env=env, check=True)
    print(f"Tester {handle}: Psibase {commit[:10]}, {theirs} packages of {file['name']} (sha256 {file['sha256']}), "
          f"{ours} built here", flush=True)


def main():
    match sys.argv[1:]:
        case ["make", folder]:
            _, theirs, ours = make(Path(folder), pin())
            print(f"{theirs + ours} packages in {folder}")
        case ["inputs", archive, built]:
            print(f"{inputs(Path(archive), Path(built), pin())} packages in {archive}")
        case ["install"]:
            install(runpy.run_path(str(ROOT/"tools/playground.py"))["SDK"])
        case _:
            raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
