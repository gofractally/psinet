"""Build network client changes from their app repos, retaining the base's
publishing and billing APIs. Only build output under out/ is ever modified.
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
BUILT = OUT / "client-sites"
RULES = {"accounts": "system/Accounts", "tokens": "user/Tokens"}


def run(*cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def git(root, *args):
    return run("git", "-C", root, *args, stdout=subprocess.PIPE).stdout


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inputs():
    rules = tomllib.loads((ROOT/"formula.toml").read_text())["client"]
    if [r["source"] for r in rules] != ["apps/" + name for name in RULES]:
        raise SystemExit("Review the network client list")
    pins = {}
    for rule in rules:
        src = ROOT / rule["source"]
        ref = git(ROOT, "rev-parse", "HEAD:" + rule["source"]).decode().strip()
        if (not re.fullmatch("[0-9a-f]{40}", rule["since"]) or not (src/".git").exists()
                or git(src, "rev-parse", "HEAD").decode().strip() != ref
                or git(src, "status", "--porcelain")):
            raise SystemExit(f"Need clean {src} at {ref}")
        pins[src.name] = [rule["since"], ref]
    return dict(pin=tomllib.loads((ROOT/"psibase.lock").read_text())["pin"]["commit"],
                clients=pins, driver=sha(Path(__file__)), encoder=sha(ROOT/"tools/app_package.py"))


def apply(src, commits, path, dest, *, exclude=None, tests=False):
    """Project a reviewed app change onto its matching directory in the build tree.
    Git must match every hunk. A changed upstream context requires review.
    """
    paths = [path] + ([":(exclude)" + exclude] if exclude else [])
    patch = git(src, "diff", "--no-ext-diff", "--no-renames", "--binary", "-U1", *commits, "--", *paths)
    if path == "rust/accounts-client-plugin/src":
        # Both trees inserted methods at the start of the same impl. Anchor
        # the app's additions before the pin's first method. Keep every line
        # of both implementations and require both context lines to match.
        anchor = b"     async fn login(&self, _user: String, _service: String, _chain: String) -> Result<()> {\n"
        first = b"     async fn propose_child(&self, slot: u8, label: String) -> Result<()> {\n"
        if (patch.count(anchor) != 1 or
                b"impl ApiHandler for Accounts {\n" + first[1:] not in (dest/"lib.rs").read_bytes()):
            raise SystemExit("Review the Accounts picture and subaccount integration")
        patch = patch.replace(anchor, first)
    if tests:
        # Standalone tests use the SDK's window shim and project-relative
        # imports. The native page suite uses the same cases under Vitest.
        patch = patch.replace(b"../../ui/src/lib/", b"../lib/").replace(b"../../ui/src/components/", b"./")
        patch = re.sub(rb'testWindow.location = new URL\("([^"]+)"\);',
                       rb'g.window = { location: { href: "\1" } };', patch)
    if not patch:
        raise SystemExit(f"No client changes found at {src/path}")
    run("git", "apply", "--no-index", "-p" + str(1 + len(Path(path).parts)),
        cwd=dest, input=patch, env=dict(os.environ, GIT_CEILING_DIRECTORIES=str(dest.parent)))


def token_page(pin, commits):
    src = ROOT/"apps/tokens"
    pages = OUT/"pages"/pin
    ui = pages/"packages/user/Tokens/ui"
    # The prepared page tree has the base's pinned dependencies and PSIO compiler.
    # Stage the page temporarily, even when a build fails.
    with tempfile.TemporaryDirectory(dir=pages) as directory:
        tmp = Path(directory)
        ui.rename(tmp/"base")
        try:
            shutil.copytree(OUT/"src"/pin/"packages/user/Tokens/ui", ui)
            # Only source changes belong in the native page. The standalone
            # project's common and vendor directories are now CID mounts.
            apply(src, commits, "ui/src", ui/"src", exclude="ui/src/components/token-icon.tsx")
            apply(src, commits, "tests/components", ui/"src/components", tests=True)
            # Same shared UI library, provided by the web workspace alias.
            icon = Path("ui/src/components/token-icon.tsx")
            component = (src/icon).read_text().replace('"../../shared/lib/utils"', '"@shared/lib/utils"')
            (ui.parent/icon).write_text(component)
            api = ui.parent/"client-plugin/api"
            run("node", pages/"packages/prepare-page-queries.mjs",
                "--tool", pages/".psinet/psio-js/tools/pql-prepare.mjs",
                "--schema", api/"schema.bin", "--sdl", api/"schema.graphql",
                "--queries", "src/queries", "--out", "src/generated",
                "--stamp", tmp/"stamp", "--depfile", tmp/"deps", "--depfile-target", "stamp", cwd=ui)
            for command in ("build", "test"):
                run("yarn", command, cwd=ui, env=dict(os.environ, YARN_ENABLE_NETWORK="0", YARN_ENABLE_TELEMETRY="0"))
            return {p.relative_to(ui/"dist").as_posix(): p.read_bytes()
                    for p in (ui/"dist").rglob("*") if p.is_file()}
        finally:
            shutil.rmtree(ui, ignore_errors=True)
            (tmp/"base").rename(ui)


def compile_clients(info):
    pin = info["pin"]
    target = OUT/"target"/pin
    for app, (since, _) in info["clients"].items():
        src = ROOT/"apps"/app
        if subprocess.run(["git", "-C", src, "cat-file", "-e", since+"^{commit}"],
                          stderr=subprocess.DEVNULL).returncode:
            # A shallow clone may lack the exact pre-change commit.
            run("git", "-C", src, "fetch", "--no-tags", "--depth=1", "origin", since)
    with tempfile.TemporaryDirectory(dir=target) as scratch:
        work = Path(scratch)/"source"
        shutil.copytree(OUT/"src"/pin, work, symlinks=True)
        for app, place in RULES.items():
            dest = work/"packages"/place/"client-plugin"
            for role, folder in (("api", dest/"api/src"), ("plugin", dest/"src")):
                apply(ROOT/"apps"/app, info["clients"][app], f"rust/{app}-client-{role}/src", folder)
        run(target/"rust/release/cargo-psibase", "--target-dir", target/"clients",
            "module", "--target", "wasm32-wasip1", "-p", "accounts-client-plugin",
            "-p", "tokens-client-plugin", "--", "--locked", cwd=work/"packages/user")
    wasm = target/"clients/wasm32-wasip1/release"
    sites = {app: {"client/client-plugin.wasm": (wasm/(app+"_client_plugin.wasm")).read_bytes()}
             for app in RULES}
    sites["accounts"]["client/ROBOT-CREDITS.txt"] = (
        ROOT/"apps/accounts/rust/accounts-client-plugin/ROBOT-CREDITS.txt").read_bytes()
    sites["tokens"].update(token_page(pin, info["clients"]["tokens"]))
    return sites


def package(base, out, account, files):
    """Keep service Wasms, CLI, permissions, listing, metadata and boot scripts intact."""
    compress = runpy.run_path(str(ROOT/"tools/app_package.py"))["compress"]
    prefix = f"site/{account}/"
    with zipfile.ZipFile(base) as old, zipfile.ZipFile(out, "w") as new:
        if prefix+"client/client-plugin.wasm.br" not in old.namelist():
            raise SystemExit(f"Review the client layout of {base}")
        for member in old.infolist():
            path = member.filename.removesuffix(".br")
            if path.startswith(prefix):
                local = path[len(prefix):]
                if local == "client/client-plugin.wasm" or (account == "tokens" and
                        (local.startswith("assets/") or local in ("_immutable.txt", "index.html", "approve.html"))):
                    continue
                if local in files:
                    raise SystemExit(f"Refusing to replace unexpected {path}")
            new.writestr(member, old.read(member))
        for path, raw in sorted(files.items()):
            if str(ROOT).encode() in raw or str(Path.home()).encode()+b"/" in raw:
                raise SystemExit(f"Local path in {path}")
            data = raw if path.startswith("_") else compress(raw)
            name = prefix + path + (".br" if len(data) < len(raw) else "")
            new.writestr(zipfile.ZipInfo(name), data)


def clients(build=False):
    info = inputs()
    base = OUT/"cache"/info["pin"]/"share/psibase/packages"
    names = [place.split("/")[1]+".psi" for place in RULES.values()]
    info["base"] = {name: sha(base/name) for name in names}
    record = BUILT/"receipt.json"
    if record.is_file():
        last = json.loads(record.read_bytes())
        if last.get("inputs") == info and all((BUILT/n).is_file() and
                last["packages"].get(n) == sha(BUILT/n) for n in names):
            return last["packages"]
    if not build:
        raise SystemExit("Build the current client sites with python3 -I tools/client-sites.py")
    sites = compile_clients(info)
    BUILT.mkdir(exist_ok=True)
    for app, name in zip(RULES, names):
        package(base/name, BUILT/name, app, sites[app])
    result = {name: sha(BUILT/name) for name in names}
    record.write_text(json.dumps(dict(inputs=info, packages=result), indent=2)+"\n")
    return result


if __name__ == "__main__":
    print(clients(True))
