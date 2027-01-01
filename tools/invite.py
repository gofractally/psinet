"""Build and verify Psinet's two Invite packages from the same source tree."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
INVITE = ROOT / "invite"
OUT = ROOT / "out"
PACKAGES = ("InviteService", "Invite")
DEPENDENCIES = ("Accounts", "Aes", "Base64", "Credentials", "Host", "InviteService", "Nft",
                "Permissions", "Tokens", "Transact", "Ipfs", "HttpServer", "Vault", "AppStore")
SCRIPTS = ("postinstall.json", "postboot.json")


def inputs():
    """The receipts track the Git tree and pin separately from build logic."""
    h = hashlib.sha256()
    for p in [Path(__file__), *sorted(HERE.glob("invite-*.sh")), HERE/"invite-client-check.mjs", HERE/"page-member.py"]:
        h.update(p.read_bytes())
    return h.hexdigest()


def require(condition, message):
    if not condition:
        raise SystemExit("invite: " + message)


def run(*cmd, **opts):
    subprocess.run(cmd, check=True, **opts)


@contextlib.contextmanager
def same_folder(folder):
    """A folder made empty for one build and removed after it, of the SAME name every time.

    The compiler names what it makes by where the sources are: from a folder
    of a new name each time, no two builds of a module were the same bytes.
    """
    if folder.is_symlink() or folder.exists():
        require(folder.is_dir() and not folder.is_symlink(), f"{folder} is not a folder this tool made")
        shutil.rmtree(folder)
    folder.mkdir()
    try:
        yield folder
    finally:
        shutil.rmtree(folder)


def component(source, target, site):
    """Retain /plugin.wasm for component clients alongside the PSSZ client."""
    with same_folder(target/"component-src") as stage:
        (stage/"psibase").symlink_to(source, target_is_directory=True)
        dest = stage/"invite"
        dest.mkdir()
        for path in ("Cargo.toml", "rust-toolchain.toml"):
            shutil.copyfile(INVITE/path, dest/path)
        for path in ("client-plugin", "cli-view", "plugin"):
            shutil.copytree(INVITE/path, dest/path, ignore=shutil.ignore_patterns(
                "target", "dist", "bindings.rs"))
        run("sh", HERE/"check-lock.sh", dest/"plugin/Cargo.lock", source/"packages/Cargo.lock",
            source/"packages/user/Cargo.lock", source/"rust/Cargo.lock")
        objects = target/"component-target"
        # Where several prefixes match a path the compiler takes the LAST one
        # given, so the widest (the home folder) is first and this build's own
        # folder is last. The other way round the home folder's won for every
        # file and the module held where psinet's folder is on this machine.
        run("cargo", "component", "build", "-r", "--locked", "--target", "wasm32-wasip1",
            "--target-dir", objects, cwd=dest/"plugin",
            env=dict(os.environ, CARGO_ENCODED_RUSTFLAGS="\x1f".join(
                [f"--remap-path-prefix={Path.home()}=/home", f"--remap-path-prefix={source}=psibase",
                 f"--remap-path-prefix={target}=build", f"--remap-path-prefix={stage}=."])))
        module = (objects/"wasm32-wasip1/release/invite.wasm").read_bytes()
        held = [("this build's folder", stage.name), ("psinet's folder", str(ROOT)),
                ("the home folder", str(Path.home()))]
        if ROOT.is_relative_to(Path.home()):
            held.append(("psinet's folder as the first prefix leaves it",
                         "/home/" + str(ROOT.relative_to(Path.home()))))
        for what, text in held:
            require(text.encode() not in module, f"plugin.wasm holds {what} ({text})")
        (site/"plugin.wasm").write_bytes(module)


def app(source, packer, root, dest):
    """Build the Files site after both the page and its clients are ready."""
    site = root/"site/invite"
    for path in ("profile.json", "appstore"):
        src = INVITE/"listing"/path
        if src.is_dir():
            shutil.copytree(src, site/path)
        else:
            shutil.copyfile(src, site/path)
    shutil.copyfile(INVITE/"site-settings/_csp", site/"_csp")
    (root/"script").mkdir()
    for name in SCRIPTS:
        shutil.copyfile(INVITE/name, root/"script"/name)
    with ZipFile(dest/"InviteService.psi") as archive:
        service = json.loads(archive.read("meta.json"))
    version = service["version"]
    meta = dict(name="Invite", version=version, scope="network", description=service["description"],
                depends=[dict(name=n, version="^"+version) for n in DEPENDENCIES],
                accounts=["invite"], services=[], exports=[dict(name="invite", service="invite")])
    (root/"meta.json").write_text(json.dumps(meta, separators=(",", ":")))
    run(packer, "compress-site", site)
    run(sys.executable, "-I", source/"libraries/psibase/sdk/pack_psi.py",
        dest/"Invite.psi", root, "meta.json", "script", "site")


def verify(folder):
    """Check the actual release units including all three service interfaces."""
    with ZipFile(folder/"InviteService.psi") as services, ZipFile(folder/"Invite.psi") as site:
        backend = json.loads(services.read("meta.json"))
        frontend = json.loads(site.read("meta.json"))
        require(backend["name"] == "InviteService" and frontend["name"] == "Invite" and
                backend["version"] == frontend["version"], "wrong package names or versions")
        require(set(backend["services"]) == {"invite", "invite+1", "invite+2"} and
                frontend["accounts"] == ["invite"] and not frontend["services"],
                "wrong service or app accounts")
        require({entry["name"] for entry in frontend["depends"]} == set(DEPENDENCIES),
                "incomplete app dependency list")
        for i, name in enumerate(("invite", "invite+1", "invite+2")):
            stem = "service/invite" + (f"/{i}" if i else "")
            config = json.loads(services.read(stem+".json"))
            require(config["schema"]["service"] == name, "incorrect schema for " + name)
            require(services.read(stem+".wasm").startswith(b"\0asm"), "invalid service " + name)
            if not i:
                require(config["server"] == "invite+1", "wrong HTTP service")
        require(services.read("service/invite/2.query.graphql").strip(), "empty PQL schema")
        require(any(a["service"] == "invite" and a["method"] == "init" for a in
                    json.loads(services.read("script/postinstall.json"))), "missing initialization")

        def read(path):
            raw = "site/invite/" + path
            copies = [n for n in site.namelist() if n in (raw, raw+".br")]
            require(len(copies) == 1, f"expected one copy of {path}")
            data = site.read(copies[0])
            if copies[0] != raw:
                data = subprocess.run(["brotli", "-dc"], input=data, capture_output=True, check=True).stdout
            require(data, "empty site member " + path)
            return data

        for path in ("index.html", "accept.js", "accept.css", "_immutable.txt"):
            read(path)
        for path in ("client/client-plugin.wasm", "cli/cli.wasm"):
            run("node", "--experimental-strip-types", HERE/"invite-client-check.mjs", path,
                input=read(path))
        require(read("plugin.wasm").startswith(b"\0asm\x0d\0\x01\0"), "expected a Wasm component")
        require(read("_csp") == (INVITE/"site-settings/_csp").read_bytes(), "wrong page policy")
        for p in (INVITE/"listing").rglob("*"):
            if p.is_file():
                require(read(p.relative_to(INVITE/"listing").as_posix()) == p.read_bytes(),
                        "wrong Store file " + p.name)
        profile = json.loads(read("profile.json"))
        for script in SCRIPTS:
            actions = json.loads(site.read("script/"+script))
            require(actions == json.loads((INVITE/script).read_bytes()), "wrong " + script)
            listing = [a["data"] for a in actions if a["sender"] == "invite" and
                       a["service"] == "appstore" and a["method"] == "listIfReady"]
            require(listing == [dict(folder="/site", name=profile["name"], line=profile["summary"],
                                     category=profile["category"])], "inconsistent listing")


def build():
    lib = runpy.run_path(str(HERE/"set-folder.py"))
    git, pin = lib["git"], lib["pinned_commit"]()
    tree = git("rev-parse", "HEAD:invite")
    require(tree and not git("status", "--porcelain", "--", "invite"), "commit the Invite sources first")
    require(git("rev-parse", "HEAD:psibase") == pin, "psibase.lock differs from the submodule")
    source = OUT/"src"/pin
    target = OUT/"target"/pin
    packer = target/"rust/release/cargo-psibase"
    require(packer.is_file() and (source/"external/psio").is_dir(),
            "prepare the pinned source and cargo-psibase with tools/build.sh and tools/accounts.sh fuel")
    packages = OUT/"packages"
    packages.mkdir(parents=True, exist_ok=True)
    work = target/"invite"
    work.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work, prefix="stage-") as tmp:
        stage = Path(tmp)
        root = stage/"app"
        site = root/"site/invite"
        (root/"site").mkdir(parents=True)
        run("sh", HERE/"invite-services.sh", source, work/"services", stage, packer)
        metadata = stage/"invite.json"
        with ZipFile(stage/"InviteService.psi") as backend:
            metadata.write_bytes(backend.read("service/invite.json"))
        run("sh", HERE/"invite-page.sh", site)
        run("sh", HERE/"invite-client.sh", source, work/"clients", site,
            env=dict(os.environ, CARGO_PSIBASE=str(packer), INVITE_SERVICE_METADATA=str(metadata),
                     PSINET_INVITE_STAGE=str(stage)))
        component(source, work, site)
        app(source, packer, root, stage)
        verify(stage)
        require(git("rev-parse", "HEAD:invite") == tree and not git("status", "--porcelain", "--", "invite"),
                "source changed during build")
        for name in PACKAGES:
            sha = hashlib.sha256((stage/(name+".psi")).read_bytes()).hexdigest()
            (stage/(name+".from")).write_text(
                f"package {name}\naccount invite\nsource invite\nagainst {pin}\ntree {tree}\n"
                f"inputs {inputs()}\nsha256 {sha}\n")
        for name in PACKAGES:
            for ext in (".psi", ".from"):
                (stage/(name+ext)).replace(packages/(name+ext))


if __name__ == "__main__":
    if sys.argv[1:] == ["check"]:
        verify(OUT/"packages")
    elif not sys.argv[1:]:
        build()
    else:
        raise SystemExit("usage: python3 -I tools/invite.py [check]")
