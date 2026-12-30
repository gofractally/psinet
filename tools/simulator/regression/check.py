#!/usr/bin/env python3
"""Exercise real nested Relay proofs in a disposable copy of a refreshed simulator."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import tomllib
import zipfile

HERE = Path(__file__).resolve().parent


def check(ok, error):
    if not ok:
        raise SystemExit(error)


def modules(cache, pin, inputs):
    # Revalidate both the package index and the two archives before extracting.
    rows = (cache / "MANIFEST").read_text().splitlines()
    check("commit " + pin in rows, "Wrong Psibase cache")
    hashes = {row[2]: row[1] for row in map(str.split, rows) if row and row[0] == "sha256"}
    registry = cache / "share/psibase/packages"

    def checked(path):
        data = path.read_bytes()
        check(sha256(data).hexdigest() == hashes.get(path.relative_to(cache).as_posix()),
              f"Manifest mismatch at {path}")
        return data

    index = {item["name"]: item["sha256"] for item in json.loads(checked(registry / "index.json"))}
    for package, service, target in [("VerifyK1", "verify-k1", "verify-k1.wasm"),
                                     ("Relay", "verify-rly", "pin-verify-rly.wasm")]:
        path = registry / (package + ".psi")
        check(sha256(checked(path)).hexdigest() == index[package], f"Bad index for {package}")
        with zipfile.ZipFile(path) as archive:
            flags = json.loads(archive.read("service/" + service + ".json"))["flags"]
            check("isVerify" in flags, f"{service} is not installed as a verifier")
            data = archive.read("service/" + service + ".wasm")
        print(service, sha256(data).hexdigest(), flush=True)
        (inputs / target).write_bytes(data)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work", type=Path, help="existing scratch folder produced by refresh.py")
    parser.add_argument("output", type=Path, help="new scratch folder")
    parser.add_argument("--cache", type=Path, required=True, help="pinned Psinet package cache")
    parser.add_argument("--psinet", type=Path, default=HERE.parents[2])
    parser.add_argument("--linked", type=Path, help="also test a separately linked verify-rly Wasm")
    args = parser.parse_args()
    net = args.psinet.resolve()
    src = args.work.resolve() / "trial/demo"
    dest = args.output.resolve()
    check(not dest.is_relative_to(src) and not dest.is_relative_to(net),
          "Choose new scratch space outside the checked-out source trees")
    pin = tomllib.loads((net / "psibase.lock").read_text())["pin"]["commit"]
    formula = tomllib.loads((net / "formula.toml").read_text())
    relay = net / "apps/relay"
    expected = next(r["pin"] for r in formula["base"] if r["account"] == "relay")
    rev = sp.check_output(["git", "-C", relay, "rev-parse", "HEAD"], text=True).strip()
    check(rev == expected, "Check out the pinned Relay submodule")
    check(not sp.check_output(["git", "-C", relay, "status", "--porcelain", "--", "rust"]),
          "Use a clean Relay crate checkout")
    dest.mkdir(parents=True, exist_ok=False)
    inputs = dest / "inputs"
    inputs.mkdir()
    modules(args.cache, pin, inputs)
    sp.run(["wasm-tools", "parse", HERE / "controls.wat", "-o", inputs / "controls.wasm"], check=True)

    # The scratch copy alone gets extra tests and a pair of test-only checker rows.
    shutil.copytree(src, dest / "demo", symlinks=True)
    user = dest / "demo/packages/user"
    for name in ("merkle-core", "relay-core", "vectors"):
        shutil.copytree(relay / "rust" / name, user / name)
    # The relay-core test imports the service-owned lookup by path.
    (user / "relay/src").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(relay / "rust/relay/src/transaction.rs", user / "relay/src/transaction.rs")
    workspace = user / "Cargo.toml"
    old = workspace.read_text()
    check(old.count("members = [") == 1, "Review the simulator workspace layout")
    workspace.write_text(old.replace("members = [", 'members = ["relay-core","merkle-core",'))
    for target, fragment in [("Cargo.lock", "additional.lock"),
                             ("relay-core/src/tests.rs", "vectors.rs"),
                             ("PsiDE/test-chain/src/vm.rs", "nested.rs")]:
        with (user / target).open("a") as file:
            file.write("\n" + (HERE / fragment).read_text())

    env = dict(os.environ, PROOF_TEST_INPUTS=str(inputs), RUSTUP_TOOLCHAIN="1.100.0")
    env.setdefault("CARGO_TARGET_DIR", str(args.work.resolve() / "trial/target"))
    env.pop("RLY_LINKED_WASM", None)
    if args.linked:
        env["RLY_LINKED_WASM"] = str(args.linked.resolve())
        print("extra linked verifier", sha256(args.linked.read_bytes()).hexdigest(), flush=True)

    def test(package, names, *flags):
        command = ["cargo", "test", "--locked", "--offline", "--lib", "-p", package,
                   *flags, "--", "--exact", "--nocapture", *names]
        result = sp.run(command, cwd=user, env=env, stdout=sp.PIPE, text=True)
        print(result.stdout, end="", flush=True)
        result.check_returncode()
        check(f"test result: ok. {len(names)} passed;" in result.stdout,
              f"Did not execute every {package} regression")

    test("relay-core", ["tests::build_nested_vectors"])
    test("pside-test-chain", ["vm::nested::six_signatures", "vm::nested::caller_boundaries"],
         "--features", "live")


if __name__ == "__main__":
    run()
