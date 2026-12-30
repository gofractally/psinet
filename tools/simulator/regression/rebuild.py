#!/usr/bin/env python3
"""Build verify-rly from each app's proof sources and compare with the pinned Relay package."""
from hashlib import sha256
from pathlib import Path
import argparse
import json
import os
import shutil
import subprocess as sp
import sys
import tarfile
import tomllib

sys.dont_write_bytecode = True
from check import check, modules

ROOT = Path(__file__).resolve().parents[3]


def snapshot(repo, revision, dest, *paths):
    """Use exactly the pinned files without copying a previous target directory."""
    git = ["git", "--no-optional-locks", "-C", repo]
    head = sp.check_output([*git, "rev-parse", "HEAD"], text=True).strip()
    check(head == revision, f"{repo} is at {head}, expected {revision}")
    check(not sp.check_output([*git, "status", "--porcelain", "--", *paths]),
          f"Use a clean source tree at {repo}")
    archive = dest.with_suffix(".tar")
    dest.mkdir(parents=True)
    sp.run([*git, "archive", "--format=tar", "-o", archive, head, "--", *paths], check=True)
    with tarfile.open(archive) as batch:
        batch.extractall(dest, filter="data")
    archive.unlink()


def run():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path, help="new scratch directory outside all inputs")
    cli.add_argument("--psinet", type=Path, default=ROOT)
    for opt in ("psibase", "psio", "relay", "bridge"):
        cli.add_argument("--" + opt, type=Path, help="checkout at the pinned revision")
    cli.add_argument("--cache", type=Path, required=True, help="trusted Psinet pin cache")
    cli.add_argument("--cargo-psibase", type=Path, required=True)
    cli.add_argument("--psitest", type=Path, required=True, help="psitest-rs from the same build")
    cli.add_argument("-j", "--jobs", type=int, default=2)
    args = cli.parse_args()
    work, net, cache = args.output.resolve(), args.psinet.resolve(), args.cache.resolve()
    base = (args.psibase or net / "psibase").resolve()
    psio = (args.psio or base / "external/psio").resolve()
    apps = {a: (getattr(args, a) or net / "apps" / a).resolve() for a in ("relay", "bridge")}
    check(args.jobs > 0, "Choose a positive number of build jobs")
    check(not any(work.is_relative_to(p) for p in (net, cache, base, psio, *apps.values())),
          "Use scratch space outside all input trees")
    pin = tomllib.loads((net / "psibase.lock").read_text())["pin"]["commit"]
    formula = tomllib.loads((net / "formula.toml").read_text())
    rows = formula["base"] + formula["catalog"]["account"]
    pins = {row["account"]: row["pin"] for row in rows if row["account"] in apps}
    work.mkdir(parents=True, exist_ok=False)
    modules(cache, pin, work)
    expected = (work / "pin-verify-rly.wasm").read_bytes()
    root = work / "platform"
    snapshot(base, pin, root, "rust", "packages", "doc", "libraries", "native")
    psio_pin = tomllib.loads((root / "libraries/psibase/kit.toml").read_text())["psio"]["commit"]
    snapshot(psio, psio_pin, root / "external/psio", "rust")
    user = root / "packages/user"
    lock = (user / "Cargo.lock").read_bytes()
    verifier = user / "Relay/verify/src"
    verifier.rename(work / "platform-verifier")
    release = work / "target/wasm32-wasip1/release"
    result = {"psibase": pin, "psio": psio_pin, "apps": pins,
              "verifier": sha256(expected).hexdigest(), "bytes": len(expected), "builds": {}}
    for name, repo in apps.items():
        snapshot(repo, pins[name], work / name, "rust")
        src = work / name / "rust"
        # Bridge uses Relay's proof data types but has no checker entry point.
        entry = src / "verify-relay/src" if name == "relay" else work / "platform-verifier"
        for source, dest in ((src / "merkle-core/src", user / "Merkle/core/src"),
                             (src / "relay-core/src", user / "Relay/core/src"),
                             (entry, verifier)):
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(source, dest, copy_function=shutil.copy)
        # Reuse Cargo dependencies but always relink the final Wasm.
        (release / "verify-relay.wasm.from").unlink(missing_ok=True)
        output = release / "verify-relay.wasm"
        output.unlink(missing_ok=True)
        sp.run([args.cargo_psibase.resolve(), "build", "--manifest-path", user / "Relay/Cargo.toml",
                "--target-dir", work / "target", "--psitest", args.psitest.resolve(),
                "-j", str(args.jobs), "-p", "verify-relay"], cwd=work, check=True,
               env=dict(os.environ, CARGO_NET_OFFLINE="true", CARGO_BUILD_JOBS=str(args.jobs)))
        check((user / "Cargo.lock").read_bytes() == lock, "Cargo changed the platform lock")
        data = output.read_bytes()
        actual = sha256(data).hexdigest()
        check(data == expected, f"{name} built {actual}, expected {result['verifier']}")
        (work / f"{name}-verify-rly.wasm").write_bytes(data)
        result["builds"][name] = actual
        print(name, len(data), actual, flush=True)
    (work / "verified.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    run()
