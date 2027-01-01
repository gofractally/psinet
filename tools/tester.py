#!/usr/bin/env python3
"""The tester of the pin, for the Rust tests of the apps.

A chain case of an app runs on Psibase's own tester, built for a page, with
the pin's own packages. The SDK takes all of it as one folder named by its
content; tester.lock at the root holds that name, and the SDK checks every
byte it reads against it.

  psitestw.wasm   the tester of the pin (a file psinet.lock names)
  index.json      the pin's package index, cut down to the packages below
  <Name>.psi      XDefault and TestDefault, each package a suite names before
                  the app's own, and everything those depend on

usage: tester.py make FOLDER    write the folder; `psidk tester lock FOLDER`
                                then prints the tester.lock of a new pin
       tester.py pack FOLDER    freeze the complete packages of a new tester
       tester.py install        verify the package set against this build,
                                then check the complete folder against tester.lock
"""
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
    (folder/"index.json").write_text(json.dumps(kept, separators=(",", ":")))
    shutil.copyfile(module(commit), folder/"psitestw.wasm")
    for entry in kept:
        require(PACKAGE.fullmatch(entry["file"].removesuffix(".psi")) and entry["file"].endswith(".psi"),
                f"unexpected package file {entry['file']}")
        path = packages/entry["file"]
        require(path.is_file() and not path.is_symlink() and
                hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"],
                f"package checksum mismatch: {path.name}")
        shutil.copyfile(path, folder/entry["file"])
    return len(kept)


def pack(folder, commit):
    """Publish only the index and the packages it names. Keep the Wasm separate."""
    entries = json.loads((folder/"index.json").read_bytes())
    with tempfile.NamedTemporaryFile(dir=folder.parent, delete=False) as f:
        with zipfile.ZipFile(f, "w") as z:
            for name in ["index.json"] + sorted(e["file"] for e in entries):
                require(name == "index.json" or re.fullmatch(r"[A-Za-z][A-Za-z0-9-]{0,62}\.psi", name),
                        "invalid tester file")
                info = zipfile.ZipInfo(name)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, (folder/name).read_bytes())
    path = Path(f.name)
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    target = folder.parent/f"tester-packages-{commit[:10]}-{sha[:16]}.zip"
    path.replace(target)
    print(target.name, sha, target.stat().st_size)


def contents(data):
    """Everything that can affect service code, metadata and install actions.
    Keep the identity of site owners too: the package loader derives the
    order of Files dependencies from the existence of site/ entries, even
    though boot_with() sets install_ui=false. Host data is installed too.
    """
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "duplicate package member")
        owners = {tuple(n.split("/")[:2]) for n in names if n.startswith(("site/", "data/"))}
        core = {n: archive.read(n) for n in names if not n.startswith(("site/", "data/"))}
        return owners, core


def apply_snapshot(folder, source):
    # Some UI Wasms embed local diagnostic paths. Use the exact published
    # clients in tests. Never replace the packages used to boot the node.
    with zipfile.ZipFile(source) as z:
        files = set(p.name for p in folder.iterdir()) - {"psitestw.wasm"}
        require(len(z.namelist()) == len(files) and set(z.namelist()) == files,
                "tester packages differ from the pin or suites")
        require(all(i.file_size <= 64 << 20 and i.compress_type == zipfile.ZIP_STORED for i in z.infolist()),
                "invalid tester snapshot")
        index = z.read("index.json")
        for name in sorted(files - {"index.json"}):
            path, published = folder/name, z.read(name)
            require(contents(path.read_bytes()) == contents(published),
                    f"{name}: tester service, metadata, boot scripts or site owners differ from this build")
            path.write_bytes(published)
        (folder/"index.json").write_bytes(index)


def snapshot(commit):
    entries = [f for f in tomllib.loads((ROOT/"psinet.lock").read_text())["file"]
               if f["name"].startswith("tester-packages-")]
    # Other pins may already build identical clients on all platforms.
    if not entries:
        return None
    entry = entries[0]
    require(len(entries) == 1 and entry["name"] == f"tester-packages-{commit[:10]}-{entry['sha256'][:16]}.zip",
            "expected one tester package archive matching the pin and digest")
    path = OUT/"fetched"/entry["name"]
    require(path.is_file() and not path.is_symlink() and path.stat().st_size == entry["bytes"] and
            hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"],
            f"missing or damaged {path.name}: run tools/fetch.sh")
    return path


def install(sdk):
    deps = runpy.run_path(str(ROOT/"tools/app-deps.py"))
    lock = deps["read_tester"](ROOT/"tester.lock")
    commit = pin()
    env = dict(os.environ, PSIDK_HOME=str(sdk.parent))
    with tempfile.TemporaryDirectory(dir=sdk.parent.parent) as scratch:
        made = Path(scratch)/"made"
        count = make(made, commit)
        if source := snapshot(commit):
            apply_snapshot(made, source)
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
        case ["pack", folder]:
            pack(Path(folder), pin())
        case ["install"]:
            install(runpy.run_path(str(ROOT/"tools/playground.py"))["SDK"])
        case _:
            raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
