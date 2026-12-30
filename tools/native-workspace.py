#!/usr/bin/env python3
"""Stage a native Cargo workspace with the app's locked libraries and Psinet platform."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import tarfile
import tempfile
import tomllib

TOP = Path(__file__).resolve().parents[1]
DEPS = runpy.run_path(str(TOP / "tools/app-deps.py"))
require = DEPS["require"]


def snapshot(repo, revision, dest, *paths):
    dest.mkdir(parents=True)
    with subprocess.Popen(["git", "--no-replace-objects", "-C", repo, "archive", revision,
                           "--", *paths], stdout=subprocess.PIPE, env=DEPS["git_env"]()) as proc:
        with tarfile.open(fileobj=proc.stdout, mode="r|") as archive:
            archive.extractall(dest, filter="data")
        require(proc.wait() == 0, f"Cannot export {revision} from {repo}")


def platform(base, psio, app, dest):
    selection = DEPS["read_platform"](app / "platform.lock")
    require(selection == DEPS["read_platform"](TOP / "platform.lock"), "App platform differs from Psinet")
    profiles = (json.loads(path.read_bytes()) for path in (TOP / "tools/platform/profiles").glob("*.json"))
    matched = [p for p in profiles if p["handle"] == selection["handle"]]
    require(len(matched) == 1, "Expected one matching platform profile")
    profile = matched[0]
    pin = tomllib.loads((TOP / "psibase.lock").read_text())["pin"]["commit"]
    require(pin == profile["psibase"], "Native and guest Psibase pins differ")
    snapshot(base, pin, dest, "rust", "packages", "doc", "libraries", "native")
    kit = tomllib.loads((dest / "libraries/psibase/kit.toml").read_text())
    snapshot(psio, kit["psio"]["commit"], dest / "external/psio", "rust")

    # Keep native checker support. Only the service declarations come from the
    # guest projection. The verified CID libraries supply the action wrappers.
    for name in ("mod.rs", "tokens.rs"):
        path = "rust/psibase/src/services/" + name
        text = (dest / path).read_text()
        if name == "mod.rs":
            for module in ("nft", "invite"):
                text = text.replace(f"#[allow(non_snake_case)]\npub mod {module};\n", "")
        else:
            for start, end in [("/// WHAT A TOKEN IS CALLED", "/// A token's whole name"),
                               ('#[crate::service(name = "tokens"', "// THE NAMED VALUES OF THE QUERY SCHEMA")]:
                pos = text.index(start)
                text = text[:pos] + text[text.index(end, pos):]
        data = text.encode()
        require(hashlib.sha256(data).hexdigest() == profile["patchedSha256"][path],
                f"Platform source mismatch in {path}")
        (dest / path).write_bytes(data)


def libraries(app, scratch, psidk):
    # Cargo reads real paths. Verify the exact Git exports in an empty cache
    # before mounting them, even when the developer already has a warm cache.
    pins = {k: v for k, v in DEPS["packages"](app).items() if k.startswith("libraries/")}
    if not pins:
        return
    pool = scratch / "pool"
    for mount, pin in pins.items():
        folder = pool / pin["handle"]
        if not folder.exists():
            DEPS["checkout"](TOP, mount, pin, folder)
    lock = scratch / "check"
    lock.mkdir()
    (lock / "dependencies.lock").write_text(json.dumps(
        dict(format=1, libraries={}, interfaces={}, packages=pins)))
    subprocess.run([psidk, "deps", "fetch", lock, "--source", pool], check=True,
                   env=dict(os.environ, PSIDK_DEPENDENCY_CACHE=str(scratch / "cache")))
    for mount, pin in pins.items():
        shutil.copytree(pool / pin["handle"], app / mount)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="clean app checkout")
    parser.add_argument("output", type=Path, help="new directory outside the checkouts")
    parser.add_argument("--psio", type=Path, required=True)
    parser.add_argument("--psidk", default="psidk")
    args = parser.parse_args()
    src, out = args.project.resolve(), args.output.resolve()
    require((src / ".git").exists() and (src / "rust/Cargo.lock").is_file(), "Expected a Rust app repo")
    require(not subprocess.check_output(["git", "-C", src, "status", "--porcelain"]),
            "Commit or stash project changes before staging HEAD")
    require(not out.exists() and not any(out.is_relative_to(p) for p in (TOP, src, args.psio.resolve())),
            "Choose a new output directory outside all checkouts")
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        scratch = Path(tmp)
        root = scratch / "workspace"
        app = root / "app"
        snapshot(src, "HEAD", app, "rust", "platform.lock", "dependencies.lock")
        libraries(app, scratch, args.psidk)
        platform(TOP / "psibase", args.psio, app, root / "psibase")
        root.rename(out)
    print(out / "app/rust")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, tarfile.TarError) as error:
        raise SystemExit(str(error)) from None
