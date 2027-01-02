"""Build the pinned Invite submodule as one native Psinet package."""
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import tomllib
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "out"
SOURCE = "apps/invite"
PACKAGES = ("PsinetInvite",)
# Invite's check of its sign-up campaign on a running chain, which its build
# writes beside the app and never into it. tools/signup.sh and the boot's
# verification run it. Kept beside the package, its sha256 in the note.
PROBE = "check-invite-campaign.cjs"


def probe_kept():
    """The kept check, if it is the one the package's note names."""
    path, note = OUT/"packages"/PROBE, OUT/"packages"/(PACKAGES[0] + ".from")
    if not path.is_file() or path.is_symlink() or not note.is_file():
        return None
    said = "probe " + hashlib.sha256(path.read_bytes()).hexdigest()
    return path if said in note.read_text().splitlines() else None


def inputs():
    return hashlib.sha256(Path(__file__).read_bytes() + (HERE/"app_package.py").read_bytes()).hexdigest()


def require(value, reason):
    if not value:
        raise SystemExit("invite: " + reason)


def checkout():
    git = runpy.run_path(str(HERE/"set-folder.py"))["git"]
    row, = (r for r in tomllib.loads((ROOT/"formula.toml").read_text())["native"]
            if r["account"] == "invite")
    require(row["source"] == SOURCE and row["packages"] == list(PACKAGES), "unexpected Invite package")
    pin = row["pin"]
    require(git("ls-tree","HEAD",SOURCE) == f"160000 commit {pin}\t{SOURCE}"
            and (ROOT/SOURCE/".git").exists()
            and git("-C",SOURCE,"rev-parse","HEAD") == pin
            and not git("-C",SOURCE,"status","--porcelain"), "expected a clean Invite checkout at "+pin)
    return row


def verify(folder):
    with ZipFile(folder/"PsinetInvite.psi") as z:
        meta = json.loads(z.read("meta.json"))
        require(meta["name"] == PACKAGES[0] and meta["services"] == ["invite","invite+1"], "wrong services")
        require(json.loads(z.read("service/invite.json"))["server"] == "invite+1", "wrong query route")
        for path in ("service/invite.wasm", "service/invite/1.wasm", "site/invite/client/client-plugin.wasm",
                     "site/invite/site/index.html","site/invite/site/join.html","site/invite/site/guest.js",
                     "site/invite/site/sponsor.js","site/invite/site/membership/contract.md"):
            require(sum(n.removesuffix(".br")==path for n in z.namelist())==1, "missing or duplicated "+path)
        # What the package sends when it is installed, each as the account
        # invite and in this order: the service's own start; the word that
        # makes the app public, so that a visitor who is not signed in reaches
        # its pages and queries on a node that asks who is asking, and the app
        # pays for what they ask (a sign-up page nobody signed out can open is
        # no sign-up); the listing. The end of a boot sends the listing only.
        install = json.loads(z.read("script/postinstall.json"))
        require([(x.get("sender"), x.get("service"), x.get("method")) for x in install] ==
                [("invite","invite","init"), ("invite","http","setPublic"), ("invite","appstore","listIfReady")],
                "wrong Invite install sequence")
        require(install[0]["data"] == {}, "Invite's start takes nothing")
        require(install[1]["data"] == {"isPublic": True}, "Invite's install does not make the app public")
        require(install[2]["data"].get("name") == "Invite", "wrong app listing")
        require(json.loads(z.read("script/postboot.json")) == install[2:], "wrong Invite boot sequence")


def build():
    app = checkout()
    kit = runpy.run_path(str(HERE/"set-folder.py"))
    pin = kit["pinned_commit"]()
    require(kit["git"]("rev-parse","HEAD:psibase")==pin,"platform pin differs from the gitlink")
    source = OUT/"src"/pin
    target = OUT/"target"/pin
    packer = target/"rust/release/cargo-psibase"
    tester = target/"rust-node/release/psitestr"
    require(packer.is_file() and tester.is_file() and (source/"external/psio").is_dir(),
            "prepare the pinned platform tools and PSIO first")
    work = target/"invite"
    work.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        stage = Path(tmp)
        (stage/"psibase").symlink_to(source, target_is_directory=True)
        # The two sibling trees are the layout used for the app's Cargo tests.
        # Only tracked app sources may participate, including on a warm build.
        subprocess.run(["git","-C",ROOT/SOURCE,"archive","HEAD","--format=tar","--prefix=invite/",
                        "--output",stage/"sources.tar"],check=True)
        subprocess.run(["tar","-xf",stage/"sources.tar","-C",stage],check=True)
        subprocess.run([sys.executable, "-I", stage/"invite/tools/build.py", "--packer", packer,
                        "--tester",tester,"--pages",OUT/"pages"/pin, "--target",work/"targets",
                        "--out",stage/"app"],check=True)
        archive = stage/"PsinetInvite.psi"
        runpy.run_path(str(HERE/"app_package.py"))["build_package"](app, stage/"app", archive)
        verify(stage)
        probe = stage/PROBE
        require(probe.is_file() and not probe.is_symlink(),
                "Invite's build wrote no " + PROBE + " beside the app: this Invite has no campaign check")
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        note = archive.with_suffix(".from")
        note.write_text(f"package PsinetInvite\naccount invite\nsource {SOURCE}\nagainst {pin}\ntree {app['pin']}\ninputs {inputs()}\nsha256 {digest}\n"
                        f"probe {hashlib.sha256(probe.read_bytes()).hexdigest()}\n")
        dest = OUT/"packages"
        dest.mkdir(parents=True, exist_ok=True)
        for file in (archive, probe, note):
            shutil.copyfile(file,dest/file.name)


if __name__ == "__main__":
    build()
