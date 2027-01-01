#!/usr/bin/env python3
"""The tester of the pin, for the Rust tests of the apps.

A chain case of an app runs on Psibase's own tester, built for a page, with
the pin's own packages. The SDK takes all of it as one folder named by its
content; tester.lock at the root holds that name, and the SDK checks every
byte it reads against it.

  psitestw.wasm   the tester of the pin (a file psinet.lock names)
  index.json      the pin's package index, cut down to the packages below
  <Name>.psi      XDefault and TestDefault, each package a suite names before
                  the app's own, and everything those depend on. Only
                  include site/data where the test boot installs them.

usage: tester.py make FOLDER    write the folder; `psidk tester lock FOLDER`
                                then prints the tester.lock of a new pin
       tester.py install        make it, hold its name to tester.lock, and
                                install it where the SDK looks
"""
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
        suite = ROOT/app["source"]/"tests/suite.json"
        if app["source"].startswith("apps/") and suite.is_file():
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


def for_chain(source, target, sha256_of, expected):
    """Mirror Psibase tester.rs boot_with (install_ui=false) and
    package.rs needs_ui(). Never change service modules or boot scripts.
    Client Wasm can contain absolute build paths. Those clients are not
    started by the Rust test chain. The actual network uses full packages.
    """
    require(source.is_file() and not source.is_symlink() and sha256_of(source) == expected,
            f"package checksum mismatch: {source.name}")
    with zipfile.ZipFile(source) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), f"duplicate member in {source.name}")
        script = "script/postinstall.json"
        actions = json.loads(archive.read(script)) if script in names else []
        if any(action["service"] == "sites" for action in actions):
            shutil.copyfile(source, target)
            return
        # A fixed ZIP header and no deflate keep the archive independent
        # of the local date, permissions, member order and zlib version.
        with zipfile.ZipFile(target, "x") as out:
            for name in sorted(names):
                if not name.startswith(("site/", "data/")):
                    info = zipfile.ZipInfo(name)
                    info.create_system = 3
                    info.external_attr = 0o100644 << 16
                    out.writestr(info, archive.read(name))


def make(folder, commit):
    packages = OUT/"cache"/commit/"share/psibase/packages"
    require((packages/"index.json").is_file(), f"missing the pin's packages in {packages}: run tools/build.sh")
    index = json.loads((packages/"index.json").read_bytes())
    by_name = {}
    for entry in index:
        require(entry["name"] not in by_name, f"two packages named {entry['name']} in the pin's index")
        by_name[entry["name"]] = entry
    want, todo = set(), named()
    while todo:
        name = todo.pop()
        if name in want:
            continue
        require(name in by_name, f"a suite names {name}, which is not a package of the pin")
        want.add(name)
        todo.extend(d["name"] for d in by_name[name]["depends"])
    require(len(want) <= LIMIT, f"{len(want)} packages: a tester folder holds {LIMIT} at most")
    folder.mkdir()
    kept = [entry for entry in index if entry["name"] in want]
    files = runpy.run_path(str(ROOT/"tools/set-folder.py"))
    tool = OUT/"cache"/commit/"rust/release/psibase"
    shutil.copyfile(module(commit), folder/"psitestw.wasm")
    for entry in kept:
        require(PACKAGE.fullmatch(entry["file"].removesuffix(".psi")) and entry["file"].endswith(".psi"),
                f"unexpected package file {entry['file']}")
        for_chain(packages/entry["file"], folder/entry["file"], files["sha256_of"], entry["sha256"])
    # Both fields name the actual package that the test node will receive.
    ids = files["handles"](str(tool), [str(folder/e["file"]) for e in kept])
    for entry in kept:
        path = folder/entry["file"]
        entry.update(sha256=files["sha256_of"](path), ipfs=ids[str(path)])
    (folder/"index.json").write_text(json.dumps(kept, separators=(",", ":")))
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
