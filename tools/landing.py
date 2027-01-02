"""Package the network's static front page using only the prepared page kit."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/"out"
kit = runpy.run_path(str(ROOT/"tools/app_package.py"))
BRAND = ("public/psinet.png", "artwork/psinet-name.svg", "src/network-brand.json")


def inputs():
    h = hashlib.sha256()
    for path in [Path(__file__), ROOT/"tools/app_package.py", *(ROOT/"home/ui"/p for p in BRAND)]:
        h.update(hashlib.sha256(path.read_bytes()).digest())
    return h.hexdigest()


def package(site, path):
    """There is no service or plugin on the landing page. Use Files' static handler."""
    meta = dict(name="Www", version="0.29.0", scope="network",
                description="Public network landing page",
                depends=[dict(name=k, version="^0.29.0") for k in ("HttpServer", "Ipfs")],
                accounts=["www"], services=[], exports=[])
    public = [dict(sender="www", service="http", method="setPublic", data={"isPublic": True})]
    files = {"meta.json": kit["json_bytes"](meta), "script/postinstall.json": kit["json_bytes"](public)}
    for entry in ("index.html", "signing.html", "_csp", "psinet.png"):
        if not (site/entry).is_file():
            raise SystemExit(f"Missing landing page file {entry}")
    for f in sorted(site.rglob("*")):
        if f.is_symlink() or f.suffix == ".br":
            raise SystemExit(f"Unexpected page input {f}")
        if f.is_file():
            raw = f.read_bytes()
            # Keep control files and the crawler entry readable without Brotli.
            data = raw if f.name.startswith("_") or f.name == "robots.txt" else kit["compress"](raw)
            path_in_site = f.relative_to(site).as_posix() + (".br" if len(data) < len(raw) else "")
            files["site/www/"+path_in_site] = data
    with ZipFile(path, "w") as archive:
        for key, value in sorted(files.items()):
            archive.writestr(ZipInfo(key), value)


def build(pin, tree):
    # Workspace registration must never mutate the shared page tree or the pin's yarn.lock.
    subprocess.run(["sh", "tools/page-tree.sh", "check"], cwd=ROOT, check=True)
    env = dict(os.environ, YARN_ENABLE_NETWORK="0", YARN_ENABLE_TELEMETRY="0")
    with tempfile.TemporaryDirectory(dir=OUT, prefix="landing-") as tmp:
        stage = Path(tmp)/"pages"
        opts = ["-Rc"] if sys.platform == "darwin" else ["-a", "--reflink=auto"]
        subprocess.run(["cp", *opts, OUT/"pages"/pin, stage], check=True)
        dest = stage/"packages/user/Www"
        for folder in ("ui", "site-settings"):
            shutil.copytree(ROOT/"www"/folder, dest/folder, ignore=shutil.ignore_patterns("dist", ".tmp", "node_modules"))
        for f in BRAND:
            target = dest/"ui"/f
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT/"home/ui"/f, target)
        lock = stage/"yarn.lock"
        text = lock.read_text()
        workspace = stage/"package.json"
        config = json.loads(workspace.read_bytes())
        members = config["workspaces"]["packages"]
        members.insert(members.index("packages/user/Home/ui")+1, "packages/user/Www/ui")
        workspace.write_text(json.dumps(config))
        key = '"@psibase/xadmin-ui@workspace:packages/local/XAdmin/ui":'
        if text.count(key) != 1 or '"@psibase/www-ui@workspace:' in text:
            raise SystemExit("Review landing page workspace against the new pin")
        lock.write_text(text.replace(key, (ROOT/"www/workspace.lock").read_text()+"\n"+key))
        subprocess.run(["yarn", "install", "--immutable", "--mode=skip-build"], cwd=stage, env=env, check=True)
        for command in ("test", "build"):
            subprocess.run(["yarn", command], cwd=dest/"ui", env=env, check=True)
        site = dest/"ui/dist"
        shutil.copyfile(dest/"site-settings/_csp", site/"_csp")
        archive = Path(tmp)/"Www.psi"
        package(site, archive)
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        note = archive.with_suffix(".from")
        note.write_text(f"package Www\naccount www\nsource www\nagainst {pin}\ntree {tree}\ninputs {inputs()}\nsha256 {digest}\n")
        (OUT/"packages").mkdir(exist_ok=True)
        for file in (archive, note):
            file.replace(OUT/"packages"/file.name)


if __name__ == "__main__":
    lib = runpy.run_path(str(ROOT/"tools/set-folder.py"))
    lib["home_commit"]()
    rev = lib["git"]("rev-parse", "HEAD:www")
    if not rev or lib["git"]("status", "--porcelain", "--", "www"):
        raise SystemExit("Commit the landing page and branding inputs before building")
    build(lib["pinned_commit"](), rev)
