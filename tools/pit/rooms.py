"""Stage XRooms for the disposable Playground until the chain and SDK pins advance together."""

from pathlib import Path
import json
import os
import shutil
import subprocess
import zipfile


def inputs():
    if not os.environ.get("PSINET_XROOMS_BUILD"):
        return {}
    build = Path(os.environ["PSINET_XROOMS_BUILD"]).resolve()
    cache = (build/"CMakeCache.txt").read_text().splitlines()
    source, = [Path(line.split("=", 1)[1]) for line in cache if line.startswith("CMAKE_HOME_DIRECTORY:INTERNAL=")]
    packages = build/"share/psibase/packages"
    # Keep the chain pin's XIntro and XPeers. The head builds call
    # Accounts.recoveryOf, which does not exist on this Playground pin.
    names = ("XDefault", "XRooms")
    return {**{n: packages/(n+".psi") for n in names},
            "CommonApi": source/"packages/user/CommonApi/common/packages/common-lib/dist/common-lib.js"}


def install(folder, files):
    """Keep the pinned CommonApi service and replace only its public JS module."""
    for name, source in files.items():
        out = Path(folder)/(name+".psi")
        if name != "CommonApi":
            with zipfile.ZipFile(source) as z:
                meta = json.loads(z.read("meta.json"))
                if meta["name"] != name or meta["scope"] != "local":
                    raise ValueError("Unexpected local package " + name)
                if name == "XRooms" and (meta["accounts"] != ["x-rooms"] or
                    json.loads(z.read("service/x-rooms.json")).get("flags")):
                    raise ValueError("Expected unprivileged XRooms")
            shutil.copyfile(source, out)
            continue
        sdk = source.read_bytes()
        if b"openRoom" not in sdk or b"x-rooms" not in sdk:
            raise ValueError("Build the common SDK with XRooms first")
        entry = "site/common-api/common/common-lib.js.br"
        packed = subprocess.check_output(["brotli", "-q", "10", "-c"], input=sdk)
        tmp = out.with_suffix(".tmp")
        with zipfile.ZipFile(out) as old, zipfile.ZipFile(tmp, "w") as new:
            if old.namelist().count(entry) != 1:
                raise ValueError("Expected one shared SDK")
            for row in old.infolist():
                new.writestr(row, packed if row.filename == entry else old.read(row))
        tmp.replace(out)
