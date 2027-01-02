"""Build a standard Files-backed .psi from one validated psidk app directory."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZipInfo

# Pin the encoder as well as the settings. The stored bytes determine the CID.
BROTLI = "1.2.0"


def require(value, message):
    if not value:
        raise ValueError(message)


def json_bytes(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def compress(raw):
    # Same bounded window policy as psibase_code::code_window_bits.
    window = next((b for b in (16, 18, 19, 20, 21, 22, 23)
                   if len(raw) + 16 <= 1 << b), 24)
    encoded = subprocess.check_output(
        ["brotli", "-q", "11", "-w", str(window), "-c"], input=raw)
    if len(encoded) >= len(raw):
        return raw
    require(subprocess.check_output(["brotli", "-dc"], input=encoded) == raw,
            "Brotli round trip failed")
    return encoded


def stored_file(root, file):
    path = file.relative_to(root).as_posix()
    require(not file.is_symlink(), f"unexpected symlink at {path}")
    if path.endswith(".br"):
        # SDK compiler packs are already encoded. Keep their original bytes
        # and filenames for reproducibility. Files serves the logical path.
        require(path.startswith("site/") and not file.name.startswith("_")
                and not path[:-3].lower().endswith(".br")
                and not file.with_suffix("").exists(), f"invalid encoded path at {path}")
        require(subprocess.run(["brotli", "-t", str(file)], stderr=subprocess.DEVNULL).returncode == 0,
                f"invalid Brotli stream at {path}")
    raw = file.read_bytes()
    # The node, package manager and App Store read controls and manifests as
    # stored. The source tree is a separate namespace, not a live site.
    # App Store's /listing/<account>/shot/<n> only serves original image
    # bytes. Copies in source/ and other listing artwork remain eligible.
    screenshot = re.fullmatch(r"appstore/img/screenshot-[1-9][0-9]*\.(png|webp|jpg)", path)
    use_br = (path.startswith(("source/", "appstore/"))
              or path.startswith("site/") and not file.name.startswith("_")
              or path.endswith(".wasm"))
    data = compress(raw) if use_br and not screenshot and raw and not path.endswith(".br") else raw
    row = dict(path=path, size=len(raw), sha256=sha256(raw).hexdigest(),
               storedPath=path + (".br" if data is not raw else ""),
               storedSize=len(data), storedSha256=sha256(data).hexdigest())
    return row, data


def identity(app):
    """The account identifies the package. The full Git revision identifies its sources."""
    require(re.fullmatch("[0-9a-f]{40}", app["pin"]), "expected a Git commit id")
    # Equal precedence for two different +commits leaves the upgrade
    # solver switching between them. Keep the commit for exact provenance.
    version = app.get("packageVersion", "0.1.0")
    require(isinstance(version, str) and re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version),
            "expected major.minor.patch for packageVersion")
    return "Psinet" + app["account"].title().replace("-", ""), version + "+" + app["pin"]


def build_package(app, root, dest):
    """Return the stored inventory. The uncompressed SDK build is never edited."""
    version = subprocess.check_output(["brotli", "--version"], text=True).strip()
    require(version.split()[-1] == BROTLI, f"expected Brotli {BROTLI}, found {version}")
    name = app["account"]
    manifest = json.loads((root/"psibase.json").read_bytes())
    require(re.fullmatch("[a-z][a-z0-9-]*", name) and manifest["account"] == name,
            "wrong package account")
    code = manifest.get("code", {})
    targets = list(code.values())
    require(len(targets) == len(set(targets)), "duplicate service account")
    require(all(t == "" or re.fullmatch(r"\+[1-9][0-9]{0,2}", t)
                and int(t[1:]) <= 255 for t in targets), "invalid subaccount")
    files = {}
    for path, suffix in code.items():
        require(re.fullmatch(r"server/[a-zA-Z0-9_-]+\.wasm", path), "invalid service path")
        wasm = root/path
        service = name + suffix
        schema = json.loads(wasm.with_suffix(".schema.json").read_bytes())
        require(schema["service"] == service, f"{path} schema is for another account")
        entry = dict(flags=[], schema=schema)
        if not suffix:
            if app.get("http") == "self":
                entry["server"] = name
            elif "+1" in targets:
                entry["server"] = name + "+1"
        prefix = "service/" + service.replace("+", "/")
        files[prefix+".json"] = json_bytes(entry)
        # Package installers compress executable code themselves with the
        # canonical level-11 encoder and supply inflatedSize to SetCode.
        # Only the local installer archive needs the raw service module.
        files[prefix+".wasm"] = wasm.read_bytes()

    # What the app says is sent when it is installed (the manifest's
    # "install", from app.toml's [[install]]): in its order, as the app's
    # account, before the listing. An install runs them, on a new chain and
    # on a running one. The end of a boot does not send them again.
    steps = manifest.get("install", [])
    require(isinstance(steps, list) and all(
        isinstance(step, dict) and set(step) <= {"service", "method", "arguments"}
        and isinstance(step.get("service"), str) and isinstance(step.get("method"), str)
        and isinstance(step.get("arguments", {}), dict) for step in steps),
        "invalid install step")
    actions = [dict(sender=name, service=step["service"], method=step["method"],
                    data=step.get("arguments", {})) for step in steps]
    needs = ["Ipfs", "HttpServer"]
    if app.get("lists") == "yes":
        needs.append("AppStore")
        profile = json.loads((root/"profile.json").read_bytes())
        listing = dict(folder="/site", name=profile["name"], line=profile["summary"],
                       category=profile["category"])
        listed = dict(sender=name, service="appstore", method="listIfReady", data=listing)
        actions.append(listed)
        files["script/postboot.json"] = json_bytes([listed])
    extra = app.get("requires", [])
    require(isinstance(extra, list) and all(isinstance(item, str) and
            re.fullmatch("[A-Za-z][A-Za-z0-9-]*", item) for item in extra)
            and len(set(needs + extra)) == len(needs + extra), "invalid package dependencies")
    needs.extend(extra)
    if actions:
        files["script/postinstall.json"] = json_bytes(actions)
    package, version = identity(app)
    files["meta.json"] = json_bytes(dict(
        name=package, version=version,
        description=f"psinet {name} at {app['pin']}", scope="network",
        depends=[dict(name=n, version="^0.29.0") for n in needs],
        accounts=list(dict.fromkeys([name] + [name+t for t in targets])),
        services=[name+t for t in targets], exports=[]))

    # Keep paths stable. No timestamps, permissions or user paths from the
    # checkout enter the archive. Files interprets x.br as x with encoding br.
    rows = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for row, data in pool.map(lambda f: stored_file(root, f),
                                  sorted(p for p in root.rglob("*") if p.is_file())):
            rows.append(row)
            files["site/" + name + "/" + row["storedPath"]] = data
    dest.parent.mkdir(parents=True, exist_ok=True)
    staged = dest.with_suffix(".psi.part")
    with ZipFile(staged, "w") as archive:
        for path, content in sorted(files.items()):
            archive.writestr(ZipInfo(path), content)
    staged.replace(dest)
    dest.with_suffix(".json").write_bytes(json_bytes(dict(format=1, files=rows)) + b"\n")
    return rows
