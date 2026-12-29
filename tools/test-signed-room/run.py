#!/usr/bin/env python3
"""Send two signed lobby messages on a disposable local psinet chain."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import tomllib


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--disposable-playtest", action="store_true", required=True,
                        help="allow creation of one test account, public keys and posts")
    parser.add_argument("socket", type=Path)
    parser.add_argument("expected_chain_id", help="64 hex digits from the trusted boot record")
    parser.add_argument("--psibase-source", type=Path, help="prepared source tree of the pin")
    parser.add_argument("--offline", action="store_true", help="require a populated Cargo cache")
    args = parser.parse_args()
    host = os.environ.get("PSINET_HOST", "playtest.localhost")
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.localhost", host):
        parser.error("PSINET_HOST must be a single DNS label under .localhost")
    if not re.fullmatch("[0-9a-fA-F]{64}", args.expected_chain_id):
        parser.error("expected a full chain ID")
    if not args.socket.is_socket():
        parser.error("select the disposable node's Unix socket")

    here = Path(__file__).resolve().parent
    root = Path.cwd()
    pin = tomllib.loads((root / "psibase.lock").read_text())["pin"]["commit"]
    if not re.fullmatch("[0-9a-f]{40}", pin):
        parser.error("invalid psibase pin")
    exe = root / "out/cache" / pin / "rust/release/psibase"
    source = args.psibase_source or root / "out/src" / pin
    if not exe.is_file() or not os.access(exe, os.X_OK):
        parser.error(f"missing psibase program at {exe}")
    if not (source / "external/psio/rust/psio/Cargo.toml").is_file():
        parser.error("build programs from source or pass --psibase-source with external/psio")
    rooms = root / "apps/chat/rust/chat-client-plugin/src/rooms.rs"
    query = re.search(r"^mod app_room \{\n.*?^\}$", rooms.read_text(), re.M | re.S)
    if not query or "ENHANCED_SIGNATURE" not in query.group():
        parser.error(f"missing prepared Chat room query in {rooms}")

    # Cargo needs a sibling psibase/ and a new example. Preserve every checked
    # out file, including Contacts' lock. No app tree needs generated edits.
    with tempfile.TemporaryDirectory(prefix="psinet-signed-room-") as scratch:
        tmp = Path(scratch)
        (tmp / "psibase").symlink_to(source.resolve(), target_is_directory=True)
        workspace = tmp / "contacts/rust"
        shutil.copytree(root / "apps/contacts/rust", workspace,
                        ignore=shutil.ignore_patterns("target", ".git"))
        examples = workspace / "contacts-client-plugin/examples"
        examples.mkdir(exist_ok=True)
        (examples / "app-room.inc").write_text("#[allow(dead_code)]\n" + query.group() + "\n")
        shutil.copyfile(here / "probe.rs", examples / "signed_room.rs")
        cargo = ["cargo", "build", "--locked", "--manifest-path", str(workspace / "Cargo.toml"),
                 "--example", "signed_room", "--target-dir", str(root / "out/target/signed-room")]
        if args.offline:
            cargo.append("--offline")
        subprocess.run(cargo, check=True)
        # No user credentials or external proxies are needed for this test.
        probe = root / "out/target/signed-room/debug/examples/signed_room"
        env = {"HOME": str(tmp), "PATH": os.environ["PATH"], "PSINET_HOST": host}
        subprocess.run([probe, "--disposable-playtest", args.socket,
                        args.expected_chain_id, exe], check=True, env=env)


if __name__ == "__main__":
    main()
