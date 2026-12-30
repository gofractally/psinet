#!/usr/bin/env python3
"""Check the pinned app sources for the retired cross-plugin transaction ABI."""
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

# Check app interfaces, local copies of provider APIs and shipped examples.
# Broker calls such as tx_add_allowed still take a host-private ID. Table
# handles and simulated transaction IDs in test hosts are also legitimate.
JOIN = re.compile(rb"\bjoin_transaction\b")
OPENER = re.compile(rb"\blet\s+(?:mut\s+)?(\w+)\s*(?::[^=;]+)?=\s*(?:\w+::)*open_transaction\s*\(")
HANDLE = re.compile(rb"\b(\w+)\s*\.\s*handle\s*\(\s*\)")
PARAM = re.compile(rb"\b(?:tx|transaction|tx_handle|transaction_handle)\s*:\s*(?:Option\s*<\s*)?u64\b")
SOURCES = (".rs", ".md", ".js", ".mjs", ".ts", ".mts", ".tsx", ".json")


def violations(name, data):
    checks = [JOIN]
    if b"handle" in data:
        transactions = {b"tx", b"transaction", *OPENER.findall(data)}
        for match in HANDLE.finditer(data):
            if match[1] in transactions:
                yield data.count(b"\n", 0, match.start()) + 1
    # Host fixtures take IDs to simulate open transactions and retries.
    if "tests" not in Path(name).parts:
        checks.append(PARAM)
    for check in checks:
        for match in check.finditer(data):
            yield data.count(b"\n", 0, match.start()) + 1


def git(root, *args):
    return subprocess.check_output(["git", "-C", root, *args])


def check(root):
    links = git(root, "ls-tree", "-r", "-z", "HEAD", "apps").split(b"\0")
    projects = []
    for entry in links:
        if not entry.startswith(b"160000 "):
            continue
        meta, path = entry.split(b"\t", 1)
        directory = root / path.decode()
        if not (directory / ".git").exists() or git(directory, "rev-parse", "HEAD").strip() != meta.split()[2]:
            raise SystemExit(f"Initialize {directory} at its pinned commit before checking")
        projects.append(directory)
    if not projects:
        raise SystemExit("No app submodules found")
    failed = False
    for repo in [root, *projects]:
        paths = ["fuel", "invite", "home", "supervisor"] if repo == root else []
        for name in git(repo, "ls-files", "-z", "--", *paths).decode().split("\0"):
            if not name.endswith(SOURCES):
                continue
            path = repo / name
            if path.is_symlink():
                continue
            for line in sorted(set(violations(name, path.read_bytes()))):
                print(f"{path.relative_to(root)}:{line}: review legacy transaction handle", file=sys.stderr)
                failed = True
    if failed:
        raise SystemExit("Pass only the method arguments. Resolve the caller's transaction in the receiving plugin.")
    print(f"Checked {len(projects)} app repositories and Psinet's local clients.")


if __name__ == "__main__":
    check(ROOT)
