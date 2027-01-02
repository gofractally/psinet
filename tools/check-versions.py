#!/usr/bin/env python3
"""Check SDK package upgrades against local first-parent history or --base REV."""
import argparse
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tomllib

ROOT = Path(__file__).resolve().parents[1]
identity = runpy.run_path(str(ROOT / "tools/app_package.py"))["identity"]
# Earlier images shipped different pins with identical numeric versions.
# This is the first formula that distinguishes published upgrades.
FIRST_VERSIONED = "2bf1f71b44d1ce403ddafaf45df710137fbd2f5f"


def git(*args):
    # Even a partial clone must not fetch a missing object during validation.
    result = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, encoding="utf-8",
                            env=dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_ALLOW_PROTOCOL=""))
    if result.returncode:
        raise SystemExit("check-versions: " + result.stderr.strip())
    return result.stdout


def versions(text, source):
    result = {}
    try:
        formula = tomllib.loads(text)
        for app in formula.get("account", []) + formula.get("native", []):
            # Catalog candidates and base packages have no Psinet SDK package.
            if not app["source"].startswith("apps/"):
                continue
            name = app["account"]
            if name in result:
                raise ValueError(f"duplicate SDK account @{name}")
            _, full = identity(app)
            version, pin = full.split("+")
            result[name] = (tuple(map(int, version.split("."))), pin, app["source"])
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit(f"check-versions: {source}: {error}") from error
    return result


def history(base):
    if base is not None:
        yield git("rev-parse", "--verify", "--end-of-options", base + "^{commit}").strip()
        return
    # A follow-up commit, even one editing another row, must not hide a stale
    # pin. Compare today's rows to past images, so a correcting bump can pass.
    commits = git("log", "--first-parent", "--format=%H", "--diff-filter=AMD",
                  "HEAD", "--", "formula.toml", "platform.lock")
    for commit in commits.splitlines():
        yield commit
        if commit == FIRST_VERSIONED:
            return
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        print("check-versions: shallow history, only local formulas checked. "
              "Use --base REV with the previous release available locally for CI.", file=sys.stderr)


def platform_at(commit):
    if not git("ls-tree", "--name-only", commit, "--", "platform.lock").strip():
        return None
    return json.loads(git("cat-file", "blob", commit + ":platform.lock"))


def uses_platform(source, pin):
    # Only exempt a project when its immutable SDK profile proves it uses
    # no platform. Uninitialized submodules cannot prove this.
    if not re.fullmatch("apps/[a-z0-9-]+", source) or not (ROOT/source/".git").exists():
        return True
    module = ROOT/source
    names = git("-C", module, "ls-tree", "-r", "--name-only", pin).splitlines()
    if "pside.lock" not in names:
        return True
    for path in names:
        if re.fullmatch(r"(?:(?:ui/examples|(?:ui/)?templates)/[A-Za-z0-9_-]+/)?pside[.]lock", path):
            lock = json.loads(git("-C", module, "cat-file", "blob", pin+":"+path))
            if lock.get("profile") not in ("pside-web", "pside-cpp", "pside-rust"):
                return True
    return False


def check(base=None):
    text = (ROOT / "formula.toml").read_text(encoding="utf-8")
    current = versions(text, "formula.toml")
    formula = tomllib.loads(text)
    # A site inherits the platform version. Its identity is the gitlink.
    for kind, name, source in (("site", "home", "home"), ("native", "invite", "apps/invite")):
        for app in formula.get(kind, []):
            if app["account"] != name:
                continue
            pin = app.get("pin", "")
            if (app.get("source") != source or not re.fullmatch("[0-9a-f]{40}", pin)
                    or git("ls-tree", "HEAD", source).strip() != f"160000 commit {pin}\t{source}"):
                raise SystemExit(f"check-versions: {source} gitlink differs from formula.toml")
    lock = ROOT/"platform.lock"
    selected = json.loads(lock.read_bytes()) if lock.is_file() else None
    failures = {}
    for commit in history(base):
        old_platform = platform_at(commit)
        if old_platform is not None and selected is None:
            raise SystemExit("check-versions: missing platform.lock")
        if not git("ls-tree", "--name-only", commit, "--", "formula.toml").strip():
            continue
        previous = versions(git("cat-file", "blob", commit + ":formula.toml"), commit[:12])
        for name in current.keys() & previous.keys():
            version, pin, source = current[name]
            old, old_pin, _ = previous[name]
            different_platform = (selected != old_platform and version == old and pin == old_pin
                                  and uses_platform(source, pin))
            if version < old or (version == old and pin != old_pin) or different_platform:
                before = ".".join(map(str, old))
                after = ".".join(map(str, version))
                why = " (platform.lock changed)" if different_platform else ""
                failures.setdefault(name, f"@{name}: packageVersion {after} + {pin[:12]} "
                                    f"does not upgrade {before} + {old_pin[:12]} at {commit[:12]}{why}")
    if failures:
        details = "\n".join(failures[k] for k in sorted(failures))
        raise SystemExit("check-versions: formula.toml\n" + details +
                         "\nIncrease packageVersion. The installer ignores the +commit suffix.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", metavar="REV", help="compare with this local commit only")
    check(parser.parse_args().base)
