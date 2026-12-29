#!/usr/bin/env python3
"""Check SDK package upgrades against local first-parent history or --base REV."""
import argparse
import os
from pathlib import Path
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
        for app in tomllib.loads(text).get("account", []):
            # Catalog candidates and base packages have no Psinet SDK package.
            if not app["source"].startswith("apps/"):
                continue
            name = app["account"]
            if name in result:
                raise ValueError(f"duplicate SDK account @{name}")
            _, full = identity(app)
            version, pin = full.split("+")
            result[name] = (tuple(map(int, version.split("."))), pin)
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit(f"check-versions: {source}: {error}") from error
    return result


def history(base):
    if base is not None:
        yield git("rev-parse", "--verify", "--end-of-options", base + "^{commit}").strip()
        return
    # A follow-up commit, even one editing another row, must not hide a stale
    # pin. Compare today's rows to past images, so a correcting bump can pass.
    commits = git("log", "--first-parent", "--format=%H", "--diff-filter=AM",
                  "HEAD", "--", "formula.toml")
    for commit in commits.splitlines():
        yield commit
        if commit == FIRST_VERSIONED:
            return
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        print("check-versions: shallow history, only local formulas checked. "
              "Use --base REV with the previous release available locally for CI.", file=sys.stderr)


def check(base=None):
    current = versions((ROOT / "formula.toml").read_text(encoding="utf-8"), "formula.toml")
    failures = {}
    for commit in history(base):
        previous = versions(git("cat-file", "blob", commit + ":formula.toml"), commit[:12])
        for name in current.keys() & previous.keys():
            version, pin = current[name]
            old, old_pin = previous[name]
            if version < old or (version == old and pin != old_pin):
                before = ".".join(map(str, old))
                after = ".".join(map(str, version))
                failures.setdefault(name, f"@{name}: packageVersion {after} + {pin[:12]} "
                                    f"does not upgrade {before} + {old_pin[:12]} at {commit[:12]}")
    if failures:
        details = "\n".join(failures[k] for k in sorted(failures))
        raise SystemExit("check-versions: formula.toml\n" + details +
                         "\nIncrease packageVersion. The installer ignores the +commit suffix.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", metavar="REV", help="compare with this local commit only")
    check(parser.parse_args().base)
