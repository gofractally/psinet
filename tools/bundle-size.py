#!/usr/bin/env python3
"""Report the Files payload of a release or compare two releases of one app.

Pass a psidk release directory or a .psi file with its accompanying inventory.
The result excludes installation-only files and any physical block sharing.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import runpy
import subprocess
from zipfile import ZipFile

packer = runpy.run_path(str(Path(__file__).with_name("app_package.py")))
require = packer["require"]


def inventory(path):
    if path.is_dir():
        version = subprocess.check_output(["brotli", "--version"], text=True).split()[-1]
        require(version == packer["BROTLI"], f"Expected Brotli {packer['BROTLI']}")
        name = json.loads((path / "psibase.json").read_bytes())["account"]
        rows = []
        for f in sorted(path.rglob("*")):
            require(not f.is_symlink(), f"Unexpected symlink at {f}")
            if f.is_file():
                rows.append(packer["stored_file"](path, f)[0])
        return name, rows
    require(path.suffix == ".psi", "Expected a release directory or .psi")
    data = json.loads(path.with_suffix(".json").read_bytes())
    require(data["format"] == 1, "Expected format 1 inventory")
    rows = data["files"]
    with ZipFile(path) as archive:
        names = [n for n in archive.namelist() if n.startswith("site/")]
        require(names and len(names) == len(set(names)), "Missing or repeated archive entry")
        account = names[0].split("/")[1]
        paths = {"site/" + account + "/" + r["storedPath"]: r for r in rows}
        require(len(paths) == len(rows) and set(names) == paths.keys(), "Inventory path mismatch")
        for name, row in paths.items():
            content = archive.read(name)
            require(len(content) == row["storedSize"] and sha256(content).hexdigest() == row["storedSha256"],
                    f"Inventory mismatch at {name}")
        require(json.loads(archive.read("site/" + account + "/psibase.json"))["account"] == account,
                "Package account mismatch")
        return account, rows


def totals(rows):
    groups = defaultdict(int)
    for row in rows:
        folder, sep, _ = row["path"].partition("/")
        groups[folder if sep else "(root)"] += row["storedSize"]
    return {"files": len(rows), "storedBytes": sum(groups.values()), "folders": dict(sorted(groups.items()))}


def compare(first, second=None):
    name, rows = inventory(first)
    before = totals(rows)
    if second is None:
        return {"account": name, **before}
    other, rows = inventory(second)
    require(name == other, "Choose two versions of the same account")
    after = totals(rows)
    return {"account": name, "before": before, "after": after,
            "savedBytes": before["storedBytes"] - after["storedBytes"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path, nargs="?")
    args = parser.parse_args()
    print(json.dumps(compare(args.before, args.after), indent=2))
