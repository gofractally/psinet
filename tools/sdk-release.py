"""Select one PsiSDK release from the local names in psinet.lock.

tools/fetch.sh checks the actual archives. Neither a URL nor a directory left
by an earlier install determines the version used by the builder.

A release names a program for one machine kind or more of HOSTS, all of the
one version, and the four packs of that version. Asked with a machine kind
(the second argument), a release that names no program for it is refused.
"""
from pathlib import Path
import re
import sys
import tomllib

HOSTS = {"macos-arm64", "linux-x86_64", "linux-arm64"}
PACKS = {"psisdk-common.tar.xz", "psisdk-rust.tar.xz", "psisdk-cpp.tar.xz", "psidk-units.tar.xz"}


def sdk_release(lock, machine=None):
    try:
        with lock.open("rb") as stream:
            files = tomllib.load(stream).get("file", [])
    except (OSError, ValueError) as error:
        raise SystemExit(f"{lock}: {error}") from error

    def refuse(reason):
        raise SystemExit(f"{lock}: {reason}")

    if not isinstance(files, list):
        refuse("expected [[file]] entries")
    versions = {}
    packs = set()
    for item in files:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            refuse("expected [[file]] entries with names")
        name = item["name"]
        if name.startswith("psidk-"):
            host = item.get("host")
            if not isinstance(host, str) or host not in HOSTS or host in versions:
                refuse(f"unexpected or duplicate SDK host for {name}")
            match = re.fullmatch(r"psidk-([0-9][a-zA-Z0-9]*(?:[.+_-][a-zA-Z0-9]+)*)-" +
                                 re.escape(host) + r"\.tar\.gz", name)
            if not match or item.get("unpack") != "sdk/" + name.removesuffix(".tar.gz"):
                refuse(f"SDK name, host and unpack path must agree for {name}")
            versions[host] = match[1]
        elif name.startswith("psisdk-packs-"):
            if item.get("host") != "any" or "unpack" in item or name in packs:
                refuse(f"expected one shared, packed copy of {name}")
            packs.add(name)
    if not versions or len(set(versions.values())) != 1:
        refuse(f"every SDK host must name the same release, found {versions}")
    if machine is not None and machine not in versions:
        refuse(f"no SDK for {machine}: this release names {sorted(versions)}")
    version = next(iter(versions.values()))
    expected = {f"psisdk-packs-{version}/{pack}" for pack in PACKS}
    if packs != expected:
        refuse(f"SDK {version} pack mismatch, missing {sorted(expected - packs)}, unexpected {sorted(packs - expected)}")
    return version


if __name__ == "__main__":
    print(sdk_release(Path(sys.argv[1]), *sys.argv[2:3]))
