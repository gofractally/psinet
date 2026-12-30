#!/usr/bin/env python3
"""Build a disposable Psinet native replay, simulator kit and browser workers."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import tomllib
import zipfile
import zlib

HERE = Path(__file__).resolve().parent
BASE = {
    "accounts": "AccountsService", "auth-any": "AuthAny", "db": "Db", "nft": "Nft",
    "tokens": "Tokens", "terms": "Tokens", "transact": "TransactService",
    "verify-r1": "VerifyR1", "tickets": "Tickets", "tickets+1": "Tickets", "tickets+255": "Tickets",
}
LIVE = {"accounts+1": "AccountsService", "http": "HttpServer", "nft+1": "Nft", "tokens+1": "Tokens"}
PROJECT = {"tickets": "tickets", "tickets+1": "tickets-query", "tickets+255": "tickets-validate"}


def digest(data):
    return sha256(data).hexdigest()


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


def json_file(path, obj):
    path.write_text(json.dumps(obj, indent=2) + "\n")


def toml(path):
    return tomllib.loads(path.read_text())


def stage_assets(cache, pin, deployment, kit, clients):
    """Only read package bytes whose hash is in the Psinet cache manifest."""
    lines = (cache / "MANIFEST").read_text().splitlines()
    check("commit " + pin in lines, "cache is from a different Psibase revision")
    hashes = {s[2]: s[1] for row in lines if row.startswith("sha256 ") for s in [row.split()]}
    registry = cache / "share/psibase/packages"

    def verify(path):
        actual = digest(path.read_bytes())
        check(hashes.get(path.relative_to(cache).as_posix()) == actual, f"Bad package digest {path}")
        return actual

    verify(registry / "index.json")
    index = {r["name"]: r for r in json.loads((registry / "index.json").read_bytes())}

    def package(name):
        path = registry / (name + ".psi")
        check(verify(path) == index[name]["sha256"], f"Bad package index for {name}")
        return zipfile.ZipFile(path)

    streams = {}
    for file, slots in (("services.json", BASE), ("live.json", LIVE)):
        services = []
        for account, pkg in slots.items():
            row = {"account": account, "package": pkg}
            schema = None
            if pkg == "Tickets":
                row["source"] = "server/" + PROJECT[account] + ".wasm"
                module = (deployment / row["source"]).read_bytes()
                if account == "tickets":
                    raw = (deployment / "server/tickets.schema.json").read_bytes()
                    schema = b'{"flags":[],"server":"tickets+1","schema":' + raw + b"}"
            else:
                with package(pkg) as z:
                    prefix = "service/" + account.replace("+", "/")
                    module = z.read(prefix + ".wasm")
                    meta = z.read(prefix + ".json")
                    flags = json.loads(meta)["flags"]
                    privileged = account in ("transact", "db", "http")
                    check(("isPrivileged" in flags) == privileged, f"Review privileges of {account}")
                    check(("isVerify" in flags) == (account == "verify-r1"), f"Review verifier {account}")
                    if account in ("accounts", "tokens", "terms", "nft"):
                        schema = meta
                row.update(version=index[pkg]["version"], archive=index[pkg]["sha256"])
            check(module.startswith(b"\0asm"), f"Bad Wasm for {account}")
            row.update(sha256=digest(module), size=len(module))
            if schema is not None:
                (kit / (account + ".json")).write_bytes(schema)
                row["schema"] = digest(schema)
            compressed = zlib.compress(module, 9)
            check(zlib.decompress(compressed) == module, f"Bad stream for {account}")
            streams[account] = digest(compressed)
            (kit / (account + ".z")).write_bytes(compressed)
            services.append(row)
        json_file(kit / file, {"format": 1, "services": services})
    json_file(kit / "streams.json", streams)
    lock = {}
    for name in ("Supervisor", "Nft", "Tokens"):
        account = name.lower()
        path = "supervisor.wasm.br" if account == "supervisor" else "client/client-plugin.wasm.br"
        with package(name) as z:
            raw = z.read("site/" + account + "/" + path)
        wasm = sp.check_output(["node", "-e", "process.stdout.write(require('node:zlib').brotliDecompressSync(require('node:fs').readFileSync(0)))"], input=raw)
        check(wasm.startswith(b"\0asm"), f"Bad client for {account}")
        (clients / (account + ".wasm")).write_bytes(wasm)
        r = index[name]
        lock[account] = dict(pkg=name, version=r["version"], packageSHA256=r["sha256"],
                             sha256=digest(wasm), services=r["services"])
    json_file(clients / "live.lock", lock)


def copy_sources(base, psio, pside, deployment, work):
    root = work / "trial/demo"
    user = root / "packages/user"
    sim = user / "PsiDE/test-chain"
    tickets = user / "Tickets"
    ignore = shutil.ignore_patterns(".git", "target", "node_modules", ".yarn")
    for folder in ("rust", "packages/system", "packages/user/Ipfs"):
        shutil.copytree(base / folder, root / folder, ignore=ignore)
    shutil.copytree(psio, root / "external/psio", ignore=ignore)
    shutil.copy(HERE / "workspace.toml", user / "Cargo.toml")
    shutil.copy(HERE / "Cargo.lock", user)
    shutil.copytree(pside / "test-chain/src", sim / "src")
    manifest = (pside / "test-chain/Cargo.toml").read_text()
    for name, target in (("psibase_client_plugin", "../../../../rust/psibase_client_plugin"),
                         ("tickets-core", "../../Tickets/core")):
        lines = manifest.splitlines()
        matches = [line for line in lines if line.startswith(name + " = ")]
        check(len(matches) == 1, f"Review simulator dependency {name}")
        manifest = manifest.replace(matches[0], name + ' = { path = "' + target + '" }')
    (sim / "Cargo.toml").write_text(manifest)
    for folder in ("core", "services", "shared", "client"):
        shutil.copytree(deployment / "source" / folder, tickets / folder)
    core = tickets / "core/Cargo.toml"
    core.write_text(core.read_text().replace("psibase-user-workspace-hack.workspace = true\n", ""))
    (tickets / "service").mkdir()
    shutil.copy(HERE / "service.toml", tickets / "service/Cargo.toml")
    (tickets / "tests/input").mkdir(parents=True)
    for stem in PROJECT.values():
        shutil.copy(deployment / ("server/" + stem + ".wasm"), tickets / "tests/input")
    shutil.copy(HERE / "generate.rs", tickets / "tests")
    helpers = (deployment / "source/tests/tickets.rs").read_text()
    check(helpers.count("\nfn ask(") == 1, "Review the Tickets test helpers")
    helpers = helpers.split("\nfn ask(")[0] + '\n#[path="../client/tickets_pass.rs"]\nmod pass;\n#[path="generate.rs"]\nmod scenario;\n'
    (tickets / "tests/tickets.rs").write_text(helpers)
    # The full native platform already exports these two interfaces.
    # Only the private test harness is compiled here. Deployed Wasms stay intact.
    for name in ("services/tickets.rs", "tests/tickets.rs"):
        path = tickets / name
        text = path.read_text()
        for alias in ("tokens", "nft"):
            old = f"use {alias}_service as {alias};"
            check(text.count(old) == 1, f"Review {name} {alias} import")
            text = text.replace(old, f"use psibase::services::{alias};")
        path.write_text(text)
    return user


def record(log, kit, deployment, reference, header):
    raw = log.read_text()
    check("1 passed" in raw and raw.count("PSIDE_JSON_START") == 1, "Incomplete psitest run")
    captured = raw.split("PSIDE_JSON_START")[1].split("PSIDE_JSON_END")[0]
    # An existing reviewed reference may have a different genesis head. The
    # second replay compares both headers and every other application byte.
    if reference:
        shutil.copy(reference / "native.json", kit)
    else:
        (kit / "native.json").write_text(captured + "\n")
    data = json.loads((kit / "native.json").read_bytes())
    summary = int(data["accounts"]["transact"]).to_bytes(8, "big").hex() + "000200"
    rows = {(db, key): value for db, key, value in data["seed"]}
    header.write_text(json.dumps([rows[2, "000100"], rows[0, summary]]))
    manifest = json.loads((kit / "services.json").read_bytes())
    for row in manifest["services"]:
        if row["account"] in ("tickets+255", "verify-r1"):
            row["checkerHash"] = data["storedCodeHashes"][row["account"]]
    json_file(kit / "services.json", manifest)
    parts = [sha256((kit / f).read_bytes()).digest() for f in ("services.json", "native.json")]
    identity = digest(b"".join(parts))
    script = (deployment / "source/tests/chain.json").read_text()
    (kit / "chain.json").write_text(script.replace(json.loads(script)["kit"], identity))
    if reference:
        for path in kit.iterdir():
            check(path.read_bytes() == (reference / path.name).read_bytes(), f"Kit mismatch: {path.name}")
    print("Tickets chain.json kit", identity, flush=True)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="new scratch directory")
    parser.add_argument("--psinet", type=Path, default=HERE.parents[1])
    parser.add_argument("--psibase", type=Path, help="clean source at psibase.lock")
    parser.add_argument("--psio", type=Path, help="defaults to PSIBASE/external/psio")
    parser.add_argument("--pside", type=Path, help="defaults to PSINET/apps/pside")
    parser.add_argument("--pside-pin", help="explicit reviewed replacement for formula.toml")
    parser.add_argument("--cache", type=Path, required=True, help="pin-specific Psinet cache with MANIFEST")
    parser.add_argument("--sdk", type=Path, required=True, help="PsiSDK source for Files CID verification")
    parser.add_argument("--tickets", type=Path, required=True, help="reviewed Rust Tickets deployment")
    parser.add_argument("--source-cid", required=True, help="expected Files CID of deployment/source")
    parser.add_argument("--tester", type=Path, required=True, help="matching psitest-rs executable")
    parser.add_argument("--reference", type=Path, help="compare against the existing reviewed test kit")
    args = parser.parse_args()
    net = args.psinet.resolve()
    base = (args.psibase or net / "psibase").resolve()
    pside = (args.pside or net / "apps/pside").resolve()
    psio = (args.psio or base / "external/psio").resolve()
    work = args.out.resolve()
    pin = toml(net / "psibase.lock")["pin"]["commit"]
    psio_pin = toml(base / "libraries/psibase/kit.toml")["psio"]["commit"]
    app_pin = args.pside_pin or next(r["pin"] for r in toml(net / "formula.toml")["account"]
                                      if r["account"] == "pside")
    for repo, rev in ((base, pin), (psio, psio_pin), (pside, app_pin)):
        got = sp.check_output(["git", "-C", repo, "rev-parse", "HEAD"], text=True).strip()
        check(got == rev, f"{repo} is at {got}, expected {rev}")
        sp.run(["git", "-C", repo, "diff", "--quiet", "HEAD", "--",
                "test-chain" if repo == pside else "."], check=True)
    cache = args.cache.resolve()
    deployment = args.tickets.resolve()
    actual = sp.check_output(["node", args.sdk / "tools/handles.mjs", "--folder",
                              deployment / "source"], text=True).strip()
    check(actual and actual == args.source_cid, f"Tickets source CID mismatch: {actual}")
    check(not any(work.is_relative_to(path) for path in (base, psio, pside, deployment, cache)),
          "Use scratch space outside the source trees")
    work.mkdir(parents=True, exist_ok=False)
    kit, clients = work / "kit", work / "out"
    kit.mkdir()
    clients.mkdir()
    stage_assets(cache, pin, deployment, kit, clients)
    user = copy_sources(base, psio, pside, deployment, work)

    home = Path.home()
    target = work / "trial/target"
    flags = (f"--remap-path-prefix={home}/.cargo=/cargo --remap-path-prefix={home}/.rustup=/rustup "
             f"--remap-path-prefix={work}=/src --remap-path-prefix={home}=/local")
    env = dict(os.environ, RUSTUP_TOOLCHAIN="1.100.0", CARGO_TARGET_DIR=str(target),
               RUSTFLAGS=flags, PSIBASE_DATADIR=str(cache / "share/psibase"))
    env.pop("PSIDE_TEST_HEADER", None)

    def cargo(*commands):
        sp.run(["cargo", *commands, "--offline", "--locked", "--lib"], cwd=user, env=env, check=True)

    wasm_target = ["--target", "wasm32-wasip1", "--release"]
    cargo("test", "--no-run", *wasm_target, "-p", "tickets")
    release = target / "wasm32-wasip1/release"
    modules = list(release.glob("build/tickets/*/out/tickets-*.wasm"))
    check(len(modules) == 1, "Expected a single native test module")
    replay = work / "replay.wasm"
    sp.run(["wasm-merge", modules[0], "env", "--all-features", "--disable-compact-imports",
            "-o", replay], check=True)

    def oracle(filename):
        path = work / filename
        with path.open("wb") as log:
            sp.run([args.tester.resolve(), replay, "pside_scenario", "--nocapture"],
                   cwd=work, env=env, stdout=log, stderr=sp.STDOUT, check=True)
        return path

    header = work / "header.json"
    first = oracle("psitest.log")
    record(first, kit, deployment, args.reference, header)
    if not args.reference:
        sp.run(["python3", HERE / "check.py", first, kit], check=True)
    env["PSIDE_TEST_HEADER"] = str(header)
    sp.run(["python3", HERE / "check.py", oracle("retry.log"), kit], check=True)
    shutil.copytree(kit, user / "PsiDE/test-chain/kit")
    cargo("test", "-p", "pside-test-chain", "--features", "live")
    for features, name in (("live", "test-chain"), ("debug-hooks", "debug-service")):
        cargo("build", *wasm_target, "-p", "pside-test-chain", "--features", features)
        path = clients / (name + ".wasm")
        shutil.copy(release / "pside_test_chain.wasm", path)
        print(name, digest(path.read_bytes()))


if __name__ == "__main__":
    run()
