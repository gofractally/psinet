#!/bin/sh
# Build Psinet's Invite UI in a private copy of the prepared page tree. The
# application uses the pin's shared TypeScript, Vite settings and CommonApi.
# The output is the uncompressed site root. The package adds plugins and CSP.
set -eu
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || {
    echo "usage: invite-page.sh <new-output-directory> [prepared-page-tree]" >&2
    exit 1
}
here=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
if [ "$#" = 1 ]; then
    sh "$here/page-tree.sh" check
fi
export YARN_ENABLE_NETWORK=0 YARN_ENABLE_TELEMETRY=0
exec python3 -I - "$here" "$@" <<'PY'
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import tomllib

top = Path(sys.argv[1]).parent
out = Path(sys.argv[2]).absolute()
if out.exists() or out.is_symlink():
    sys.exit(f"invite-page: output already exists at {out}")
pin = tomllib.loads((top / "psibase.lock").read_text())["pin"]["commit"]
pages = Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else top / "out/pages" / pin
run = os.environ.get("PSINET_RUN")
if not run and (top / "local.env").is_file():
    run = next((s.split("=", 1)[1] for s in (top / "local.env").read_text().splitlines()
                if s.startswith("PSINET_RUN=")), "")
yarn = [*shlex.split(run or ""), "yarn"]
for name in ("package.json", "yarn.lock", ".pnp.cjs"):
    source = subprocess.check_output(["git", "-C", top / "psibase", "show", f"{pin}:{name}"])
    if (pages / name).read_bytes() != source:
        sys.exit(f"invite-page: {name} does not match the pinned platform")

with tempfile.TemporaryDirectory(dir=pages.parent, prefix="invite-page-") as tmp:
    tree = Path(tmp) / "web"
    if sys.platform == "darwin":
        subprocess.run(["cp", "-cR", pages, tree], check=True)
    else:
        shutil.copytree(pages, tree, symlinks=True)
    # Psinet adds typed page calls to the broker. Apply exactly its own
    # adapter when Invite is built before the Supervisor site package.
    broker = Path("packages/user/Supervisor/ui/src/host/broker.ts")
    if "pageCall(" not in (tree / broker).read_text():
        subprocess.run(["git", "apply", "--no-index", "--whitespace=error",
                        "--include=" + str(broker), top / "supervisor/host.patch"],
                       cwd=tree, check=True,
                       env=dict(os.environ, GIT_CEILING_DIRECTORIES=str(tree.parent)))
        if "pageCall(" not in (tree / broker).read_text():
            sys.exit("invite-page: the staged broker lacks the typed page call")
    place = "packages/user/Invite/ui"
    ui = tree / place
    # Ignore any former platform copy, including its generated dist files.
    if ui.exists():
        ui.rename(Path(tmp) / "former-ui")
    shutil.copytree(top / "invite/ui", ui, ignore=shutil.ignore_patterns(
        ".tmp", ".vite-cache", "node_modules", "dist", "*.tsbuildinfo"))

    schema = Path("client-plugin/service-api/query.bin")
    (ui.parent / schema).parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(top / "invite" / schema, ui.parent / schema)

    # On newer pins Invite is no longer a member of Psibase's Yarn project.
    # Add the workspace offline, with install scripts disabled. Compare the
    # rest of the lock verbatim before using any of the resolved dependencies.
    project = tree / "package.json"
    package = json.loads(project.read_text())
    members = package["workspaces"]["packages"]
    if place not in members:
        members.append(place)
        project.write_text(json.dumps(package))
        subprocess.run([*yarn, "install", "--mode=skip-build"], check=True, cwd=tree,
                       env=dict(os.environ, YARN_ENABLE_IMMUTABLE_INSTALLS="false"))
        entries = (tree / "yarn.lock").read_text().split("\n\n")
        key = f'"@psibase/invite-ui@workspace:{place}":\n'
        kept = [entry for entry in entries if not entry.startswith(key)]
        if len(entries) != len(kept) + 1 or "\n\n".join(kept) != (pages / "yarn.lock").read_text():
            sys.exit("invite-page: adding Invite would change the pinned dependencies")

    subprocess.run([*yarn, "build"], cwd=ui, check=True)
    subprocess.run([*yarn, "test"], cwd=ui, check=True)
    dist = ui / "dist"
    for name in ("index.html", "join.html", "_immutable.txt", "accept.js", "accept.css"):
        if not (dist / name).is_file() or not (dist / name).stat().st_size:
            sys.exit(f"invite-page: missing {name}")
    shutil.copytree(dist, out)
PY
