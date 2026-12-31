#!/usr/bin/env python3
"""Stage a native Cargo workspace with the app's locked libraries and Psinet platform."""
import argparse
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
    # The platform is of the pin: tools/platform/build.mjs makes it from that
    # commit, and holds what it makes to platform.lock.
    pin = tomllib.loads((TOP / "psibase.lock").read_text())["pin"]["commit"]
    snapshot(base, pin, dest, "rust", "packages", "doc", "libraries", "native")
    kit = tomllib.loads((dest / "libraries/psibase/kit.toml").read_text())
    snapshot(psio, kit["psio"]["commit"], dest / "external/psio", "rust")

    # Keep native checker support. Only the service declarations come from the
    # guest projection. The verified CID libraries supply the action wrappers.
    for name in ("mod.rs", "tokens.rs"):
        path = "rust/psibase/src/services/" + name
        (dest / path).write_text(projected(name, (dest / path).read_text()))


def projected(name, text):
    """One service source file with the declarations the guest platform lacks removed.

    The guest build drops them by Psibase's own switch (--cfg psibase_sdk). A
    native build has no switch set, so what the switch marks goes as text."""
    mark = "#[cfg(not(psibase_sdk))]\n"
    if name == "mod.rs":
        cut = mark + "#[allow(non_snake_case)]\npub mod nft;\n"
        require(text.count(cut) == 1, "Expected the NFT module under the SDK switch")
        return text.replace(cut, "")
    for start, end in [(mark + "/// WHAT A TOKEN IS CALLED", "/// A token's whole name"),
                       (mark + '#[crate::service(name = "tokens"', "// THE NAMED VALUES OF THE QUERY SCHEMA")]:
        require(text.count(start) == 1, "Expected the Tokens actions under the SDK switch")
        pos = text.index(start)
        text = text[:pos] + text[text.index(end, pos):]
    require("psibase_sdk" not in text, "Tokens names the SDK switch outside its actions")
    return text


def libraries(app, scratch, psidk, source=None):
    # Cargo reads real paths. Verify the exact Git exports in an empty cache
    # before mounting them, even when the developer already has a warm cache.
    pins = {k: v for k, v in DEPS["packages"](app).items() if k.startswith("libraries/") or k == "rust/vectors"}
    if not pins:
        return
    pool = scratch / "pool"
    for mount, pin in pins.items():
        folder = pool / pin["handle"]
        if not folder.exists():
            if source is None:
                DEPS["checkout"](TOP, mount, pin, folder)
            else:
                origin = source / pin["handle"]
                if not origin.exists():
                    origin = source / mount
                DEPS["plain_tree"](origin)
                shutil.copytree(origin, folder)
    lock = scratch / "check"
    lock.mkdir()
    (lock / "dependencies.lock").write_text(json.dumps(
        dict(format=1, libraries={}, interfaces={}, packages=pins)))
    subprocess.run([psidk, "deps", "fetch", lock, "--source", pool], check=True,
                   env=dict(os.environ, PSIDK_DEPENDENCY_CACHE=str(scratch / "cache")))
    for mount, pin in pins.items():
        shutil.copytree(pool / pin["handle"], app / mount)
    # The same native unit tests run from rust/ and libraries/. Their
    # relative fixture paths must resolve to the same authenticated inputs.
    if (app / "rust/vectors").is_dir():
        (app / "libraries/vectors").symlink_to("../rust/vectors", target_is_directory=True)


class Fixture:
    """Read provider sources for a disposable Cargo test, never from an old app copy."""

    def __init__(self, project, temp, psidk, source):
        self.project = project
        self.root = temp / "verified"
        self.root.mkdir()
        shutil.copyfile(project / "dependencies.lock", self.root / "dependencies.lock")
        libraries(self.root, temp, psidk, source)

    def crate(self, name):
        mounted = self.root / "libraries" / name
        return mounted if mounted.is_dir() else self.project / "rust" / name

    def replace_sources(self, name, dest):
        shutil.rmtree(dest / "src")
        shutil.copytree(self.crate(name) / "src", dest / "src")

    def link(self, workspace, additions):
        """Link extra path crates into an older, locked Cargo test fixture."""
        lock = workspace / "Cargo.lock"
        data = lock.read_text()
        # Only add the new local crates and edges. A broad Cargo update could
        # silently change versions of unrelated packages in the test fixture.
        platform = tomllib.loads((workspace / "Cargo.toml").read_text())["workspace"]
        version_pin = "=" + platform["package"]["version"]
        for path, dependencies in additions.items():
            manifest = workspace / path / "Cargo.toml"
            package = tomllib.loads(manifest.read_text())["package"]["name"]
            entry = data.index(f'name = "{package}"\n')
            pos = data.index('dependencies = [\n', entry) + len('dependencies = [\n')
            lines = ""
            for name in dependencies:
                if name in ("psibase_app_keys", "psibase_names"):
                    target = workspace.parents[1] / "rust" / name
                else:
                    target = workspace / "libraries" / name
                    if not target.exists():
                        shutil.copytree(self.crate(name), target)
                        dep = target / "Cargo.toml"
                        info = tomllib.loads(dep.read_text())
                        require(info["package"]["name"] == name, f"Mismatched package {name}")
                        requires = sorted(info["dependencies"])
                        allowed = set(platform["dependencies"]) | {"psibase_client_plugin"}
                        require(set(requires) <= allowed, f"Unsupported native crate {name}")
                        text = dep.read_text()
                        for crate in requires:
                            version = info["dependencies"][crate]
                            require(version == "*" or (crate == "psibase" and version == version_pin),
                                    f"Unexpected version of {crate}")
                            replacement = f"{crate}.workspace = true"
                            if crate == "psibase_client_plugin":
                                replacement = 'psibase_client_plugin = { path = "../../../../rust/psibase_client_plugin" }'
                            line = f'{crate} = "{version}"'
                            require(line in text.splitlines(), f"Expected an exact {crate} declaration")
                            text = text.replace(line, replacement, 1)
                        dep.write_text(text)
                        data += f'\n[[package]]\nname = "{name}"\nversion = "{info["package"]["version"]}"\n'
                        if requires:
                            data += "dependencies = [\n" + "".join(f' "{n}",\n' for n in requires) + "]\n"
                if name not in tomllib.loads(manifest.read_text())["dependencies"]:
                    lines += f'{name} = {{ path = "{os.path.relpath(target, manifest.parent)}" }}\n'
                data = data[:pos] + f' "{name}",\n' + data[pos:]
            manifest.write_text(manifest.read_text().replace("[dependencies]\n", "[dependencies]\n" + lines, 1))
        lock.write_text(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="clean app checkout")
    parser.add_argument("output", type=Path, help="new directory outside the checkouts")
    parser.add_argument("--psio", type=Path, required=True)
    parser.add_argument("--psidk", default="psidk")
    parser.add_argument("--source", type=Path, help="Directory of provider CIDs or materialized library roots")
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
        # Native launchers resolve ../rust from the script's own directory.
        # Include the tracked runner from the same commit, without executing it.
        paths = ["rust", "platform.lock", "dependencies.lock"]
        runner = "tools/check-native.sh"
        if subprocess.check_output(["git", "--no-replace-objects", "-C", src, "ls-tree", "HEAD", "--", runner],
                                   env=DEPS["git_env"]()).startswith((b"100644 blob ", b"100755 blob ")):
            paths.append(runner)
        snapshot(src, "HEAD", app, *paths)
        libraries(app, scratch, args.psidk, args.source)
        platform(TOP / "psibase", args.psio, app, root / "psibase")
        root.rename(out)
    print(out / "app/rust")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, tarfile.TarError) as error:
        raise SystemExit(str(error)) from None
