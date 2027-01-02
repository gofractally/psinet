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

usage: tester.py make FOLDER    write the folder; `psidk tester lock FOLDER`
                                then prints the tester.lock of a new pin
       tester.py install        make it, hold its name to tester.lock, and
                                install it where the SDK looks
"""
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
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


def module(commit):
    """The tester psinet.lock names. Its name carries the pin it was built
    from, so a pin that moves without its tester is refused by name."""
    files = tomllib.loads((ROOT/"psinet.lock").read_text())["file"]
    found = [f["name"] for f in files if f["name"].startswith("psitestw-")]
    require(len(found) == 1, "psinet.lock names one tester, psitestw-<pin>.wasm")
    require(found[0] == f"psitestw-{commit[:10]}.wasm",
            f"psinet.lock names {found[0]}, and the pin is {commit[:10]}: build the tester of the pin")
    path = OUT/"fetched"/found[0]
    require(path.is_file() and not path.is_symlink(), f"missing {path}: run tools/fetch.sh")
    return path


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
            f"a suite names {name}, which is not a package of the pin, and psinet has built none ({path})")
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


def make(folder, commit):
    packages = OUT/"cache"/commit/"share/psibase/packages"
    require((packages/"index.json").is_file(), f"missing the pin's packages in {packages}: run tools/build.sh")
    index = json.loads((packages/"index.json").read_bytes())
    by_name = {}
    for entry in index:
        require(entry["name"] not in by_name, f"two packages named {entry['name']} in the pin's index")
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
    folder.mkdir()
    # The pin's in its index's order, then psinet's own by name.
    kept = [entry for entry in index if entry["name"] in want] + [ours[name] for name in sorted(ours)]
    (folder/"index.json").write_text(json.dumps(kept, separators=(",", ":")))
    shutil.copyfile(module(commit), folder/"psitestw.wasm")
    for entry in kept:
        require(PACKAGE.fullmatch(entry["file"].removesuffix(".psi")) and entry["file"].endswith(".psi"),
                f"unexpected package file {entry['file']}")
        source = OWN if entry["name"] in ours else packages
        shutil.copyfile(source/entry["file"], folder/entry["file"])
    return len(kept)


def install(sdk):
    deps = runpy.run_path(str(ROOT/"tools/app-deps.py"))
    lock = deps["read_tester"](ROOT/"tester.lock")
    commit = pin()
    env = dict(os.environ, PSIDK_HOME=str(sdk.parent))
    with tempfile.TemporaryDirectory(dir=sdk.parent.parent) as scratch:
        made = Path(scratch)/"made"
        count = make(made, commit)
        said = subprocess.run([sdk, "tester", "lock", made], env=env, check=True, stdout=subprocess.PIPE).stdout
        handle = json.loads(said)["handle"]
        require(handle == lock["handle"],
                f"tester.lock names {lock['handle']}, and the tester of the pin with these suites is {handle}: "
                "write tester.lock again (tools/tester.py make, then psidk tester lock)")
        made.rename(Path(scratch)/handle)
        subprocess.run([sdk, "tester", "install", ROOT, "--source", scratch], env=env, check=True)
    subprocess.run([sdk, "tester", "check", ROOT], env=env, check=True)
    print(f"Tester {handle}: Psibase {commit[:10]}, {count} packages", flush=True)


def main():
    match sys.argv[1:]:
        case ["make", folder]:
            print(f"{make(Path(folder), pin())} packages in {folder}")
        case ["install"]:
            install(runpy.run_path(str(ROOT/"tools/playground.py"))["SDK"])
        case _:
            raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
