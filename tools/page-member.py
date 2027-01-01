#!/usr/bin/env python3
"""Compiles a page of psinet's own in a private copy of the prepared page tree.

    page-member.py <ui> <place> <out> [--pages <tree>] [--needs <file>]... -- <command> [<argument>...]

<ui>     the page's source folder
<place>  the folder the page takes in psibase's yarn project, three folders
         deep (packages/<group>/<Name>/ui): its files reach the project's
         shared settings three folders up
<out>    a new folder: what <command> leaves in the page's dist/ is copied
         there
--needs  a file the built page must hold, not empty (more than one may be
         named); without it nothing is copied

A page psinet holds is compiled as a member of psibase's one yarn project
(tools/page-tree.sh says why). This tool is for the page whose place is
psinet's own to name: a folder the pin's project may not hold at all.

The prepared tree (out/pages/<pin>/, or <tree>) is taken only while its
package.json, yarn.lock and .pnp.cjs are the pin's. A private copy of it is
made beside it; <ui> is put at <place> (what the pin has there is put aside
inside the copy). Where the project does not list <place>, it is added as a
member WITH THE NETWORK OFF AND INSTALL SCRIPTS OFF, and the rest of the
lock must come out byte for byte the pin's: a page that needs a package the
pin's project does not already hold is REFUSED. Then <command> runs in the
page's folder, PAGE_TREE naming the copy, the network off for yarn. The
copy is removed when the command ends; the prepared tree is never written.

PSINET_RUN (the environment's, or local.env's) is put in front of yarn when
the member is added, as in tools/accounts.sh, and is in <command>'s
environment (empty where there is none). <command> is run as given.
"""
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import tomllib

TOP = Path(__file__).resolve().parent.parent


def refuse(message):
    sys.exit("page-member: REFUSED: " + message)


def main(argv):
    usage = "usage: page-member.py <ui> <place> <out> [--pages <tree>] [--needs <file>]... -- <command> [<argument>...]"
    if "--" not in argv:
        refuse(usage)
    cut = argv.index("--")
    head, command = argv[:cut], argv[cut + 1:]
    pin = tomllib.loads((TOP / "psibase.lock").read_text())["pin"]["commit"]
    pages, needs = TOP / "out/pages" / pin, []
    while len(head) > 3:
        if len(head) < 5 or head[3] not in ("--pages", "--needs"):
            refuse(usage)
        if head[3] == "--pages":
            pages = Path(head[4]).resolve()
        else:
            needs.append(head[4])
        del head[3:5]
    if len(head) != 3 or not command:
        refuse(usage)
    source, place, out = Path(head[0]).resolve(), head[1], Path(head[2]).absolute()
    parts = place.split("/")
    if len(parts) != 4 or parts[0] != "packages" or parts[3] != "ui" or not all(
            p and p.replace("-", "").replace("_", "").isalnum() for p in parts):
        refuse(f"'{place}' is not a page's folder of psibase's project (packages/<group>/<Name>/ui)")
    if not (source / "package.json").is_file():
        refuse(f"{source} holds no package.json")
    name = json.loads((source / "package.json").read_text()).get("name")
    if not isinstance(name, str) or not name:
        refuse(f"{source}/package.json names no page")
    if out.exists() or out.is_symlink():
        refuse(f"{out} is there already")
    for file in ("package.json", "yarn.lock", ".pnp.cjs"):
        pinned = subprocess.check_output(["git", "-C", TOP / "psibase", "show", f"{pin}:{file}"])
        if not (pages / file).is_file() or (pages / file).read_bytes() != pinned:
            refuse(f"{file} of the page tree ({pages}) is not the pin's. First: sh tools/page-tree.sh check")
    run = os.environ.get("PSINET_RUN")
    if not run and (TOP / "local.env").is_file():
        run = next((s.split("=", 1)[1] for s in (TOP / "local.env").read_text().splitlines()
                    if s.startswith("PSINET_RUN=")), "")
    yarn = [*shlex.split(run or ""), "yarn"]
    env = dict(os.environ, YARN_ENABLE_NETWORK="0", YARN_ENABLE_TELEMETRY="0", PSINET_RUN=run or "")

    with tempfile.TemporaryDirectory(dir=pages.parent, prefix="page-member-") as tmp:
        tree = Path(tmp) / "web"
        if sys.platform == "darwin":
            subprocess.run(["cp", "-cR", pages, tree], check=True)
        else:
            shutil.copytree(pages, tree, symlinks=True)
        ui = tree / place
        # What the pin has at the place, with anything a build left in it, is not the page.
        if ui.exists():
            ui.rename(Path(tmp) / "the-pins")
        ui.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(source, ui, ignore=shutil.ignore_patterns(
            ".tmp", ".vite-cache", "node_modules", "dist", "*.tsbuildinfo"))

        project = tree / "package.json"
        package = json.loads(project.read_text())
        members = package["workspaces"]["packages"]
        if place not in members:
            members.append(place)
            project.write_text(json.dumps(package))
            subprocess.run([*yarn, "install", "--mode=skip-build"], check=True, cwd=tree,
                           env=dict(env, YARN_ENABLE_IMMUTABLE_INSTALLS="false"))
            entries = (tree / "yarn.lock").read_text().split("\n\n")
            key = f'"{name}@workspace:{place}":\n'
            kept = [entry for entry in entries if not entry.startswith(key)]
            if len(entries) != len(kept) + 1 or "\n\n".join(kept) != (pages / "yarn.lock").read_text():
                refuse(f"adding {name} at {place} would change the packages the pin's project holds")

        done = subprocess.run(command, cwd=ui, env=dict(env, PAGE_TREE=str(tree)))
        if done.returncode:
            sys.exit(done.returncode)
        dist = ui / "dist"
        if not dist.is_dir():
            refuse("the command ended well and left no dist/ in the page's folder")
        for file in needs:
            if not (dist / file).is_file() or not (dist / file).stat().st_size:
                refuse(f"the built page holds no {file}")
        shutil.copytree(dist, out)


if __name__ == "__main__":
    main(sys.argv[1:])
