#!/usr/bin/env python3
# Makes psinet's SET FOLDER: the folder of packages a chain of psinet is
# booted from.
#
#   python3 -I tools/set-folder.py <folder of the base's packages> [<psibase>]
#   python3 -I tools/set-folder.py check
#
# A node reads its packages from ONE folder (share/psibase/packages of its
# installation): the .psi files, and index.json, which lists them. The
# node's admin page shows that index when a chain is created, and
# preselects the set named ProdDefault; `psibase boot ProdDefault
# --package-source <folder>` boots the same set. psibase's own folder gives
# a chain that psibase's service bills (the account vserver). This tool
# makes the folder that gives psinet's chain. In it:
#
#   - A COPY OF EVERY PACKAGE THE BASE'S ProdDefault NEEDS: what its
#     meta.json names, and what those name, to the end. Each copy is held
#     to the sha256 the base's index says of it.
#   - A COPY OF EVERY PACKAGE OF THE BASE THAT PSINET'S SET NAMES BESIDES:
#     each table `[[base]]` of formula.toml (`package = "<Name>"`), a
#     package psibase builds and its own ProdDefault does not need, and
#     what that package needs, to the end. Held to the base's index as the
#     others are.
#   - A COPY OF EVERY PACKAGE OF THE NODE'S OWN (scope "local" in the
#     index). A node installs those from the same folder, and psibase's
#     boot script installs one of them after the boot: a folder without
#     them is not a node's package folder.
#   - THE PACKAGES OF PSINET'S OWN TREE: each account of formula.toml that
#     says `package = "<Name>"`, from out/packages/<Name>.psi (which
#     tools/package.sh makes), and whatever of the base those need.
#   - THE SITES OF PSINET'S OWN TREE, EACH IN THE PLACE OF THE BASE'S
#     PACKAGE OF THE SAME NAME: each table `[[site]]` of formula.toml,
#     from out/packages/<Name>.psi (which tools/site-package.sh makes).
#     The base's package of that name is NOT copied; psinet's stands at
#     its place in the index. It is taken only while it says of itself
#     exactly what the base's says (the same meta.json, byte for byte:
#     name, version, what it needs, its accounts), so that nothing else
#     of the set changes, and only where the set needs that package.
#   - THE TESTED SDK APPS from formula.toml. Each package is bound to its
#     own Git tree and content hashes in out/playground-build.json.
#   - ProdDefault.psi, MADE HERE: meta.json plus a postboot script that
#     sets the network brand and Resources defaults. It needs what the base's needs, the
#     packages of the base that formula.toml names besides (`[[base]]`),
#     and psinet's own packages; and it names the account `psi`. A boot
#     makes an account that a package names and that is no service of the
#     package: on the auth service auth-delg, owned by root, with no code.
#     It takes the place of the base's ProdDefault UNDER THE BASE'S NAME,
#     on purpose: the admin page knows the sets by fixed names and
#     preselects by name. That is a choice made for psinet, not something
#     psibase asks for; the description inside the package says whose it
#     is. The file is written byte by byte here (two stored members, the
#     date 1980-01-01), so it is the same file wherever it is made.
#   - index.json, WRITTEN ANEW: for each package its meta.json, its file,
#     the file's sha256 and its IPFS handle, as psibase's
#     make_package_index.sh writes an entry. The handle is what `psibase
#     files id` says; <psibase> is that tool (when it is not named:
#     out/cache/<pin>/rust/release/psibase, which tools/build.sh makes).
#
# THE BASE'S FOLDER IS AN ARGUMENT AND IS ONLY READ: on a build machine it
# is the cache's (out/cache/<pin>/share/psibase/packages), elsewhere a set
# that was kept. Nothing is written until all of it has been looked at.
# The tool REFUSES, and writes nothing, when the base's index lacks a
# package that is needed (it names each, and what needs it); when a file
# is not the one the index describes (the sha256, the meta.json inside it,
# the handle <psibase> gives it); when the base's ProdDefault holds more
# than meta.json; when the folder is a set folder of psinet's already;
# when a package formula.toml names of the base (`[[base]]`) is not in the
# base's index, is named twice, or is one the base's ProdDefault names
# itself; or
# when a package of psinet's own is not of the tree psinet's commit holds
# (its note, out/packages/<Name>.from, names the tree); or when a site of
# psinet's own has no package of that name in the base to take the place
# of, says something else of itself than the base's does, or is of a
# package the set does not need.
# Which packages a package needs is read by name. Whether the versions
# agree is the boot's to say.
#
# WHAT IT LEAVES: out/set/share/psibase/packages/ (the folder; out/set is
# laid out as a node's installation is) and out/set/FROM, which says what
# it was made of. The folder before is moved to out/set.before/<time> and
# stays there. THIS TOOL REMOVES NOTHING.
#
# `check` reads out/set again: every file the index names is there with
# the sha256 it says, the folder holds no other package, and every package
# a package needs is in it. tools/boot.sh asks it first.
#
# Run with -I: nothing beside this file is loaded, and no setting of the
# caller's is read.
import hashlib
import json
import os
import re
import shutil
import io
import runpy
import tomllib
import subprocess
import sys
import time
import zipfile

SET = "ProdDefault"
ACCOUNTS_NAMED = ["psi"]
DESCRIPTION = ("psinet's set: the packages of psibase's ProdDefault, %sthe package Fuel (whose "
               "account fuel bills in place of vserver), and the account psi.")
DESCRIPTION_BASE = "psibase's %s besides, "
DESCRIPTION_SITES = (" In the place of psibase's own package of the same name: psinet's %s.")

HERE = os.path.dirname(os.path.realpath(__file__))
TOP = os.path.dirname(HERE)
OUT = os.path.join(TOP, "out")
MADE = os.path.join(OUT, "set")
INSIDE = os.path.join("share", "psibase", "packages")


def say(text):
    print("set-folder: " + text)


def refuse(text, more=()):
    sys.stderr.write("set-folder: REFUSED: %s\n" % text)
    for line in more:
        sys.stderr.write("set-folder:     %s\n" % line)
    sys.exit(1)


def short(path):
    """A path below psinet's top, said from the top."""
    return path[len(TOP) + 1:] if path.startswith(TOP + os.sep) else path


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def meta_text(path):
    """The meta.json inside a package file, as text, and the file's members."""
    try:
        with zipfile.ZipFile(path) as z:
            return z.read("meta.json").decode("utf-8").rstrip(), z.namelist()
    except (OSError, KeyError, zipfile.BadZipFile, UnicodeDecodeError) as e:
        refuse("%s is not a package file with a meta.json in it (%s)" % (short(path), e))


def entry_text(meta, file, sha256, handle):
    """One entry of an index, as psibase's make_package_index.sh writes it:
    the meta.json with its last brace turned into a comma, then the three."""
    if not meta.endswith("}"):
        refuse("the meta.json of %s does not end with a brace" % file)
    return '%s,"file":"%s","sha256":"%s","ipfs":"%s"}' % (meta[:-1], file, sha256, handle)


def read_index(folder):
    path = os.path.join(folder, "index.json")
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
        entries = json.loads(text)
    except (OSError, ValueError) as e:
        refuse("%s could not be read as an index (%s)" % (short(path), e))
    by_name = {}
    for e in entries if isinstance(entries, list) else [None]:
        if not isinstance(e, dict) or not all(
                isinstance(e.get(k), str) for k in ("name", "file", "sha256", "ipfs")):
            refuse("%s holds an entry that is not a package's" % short(path))
        if e["file"] != e["name"] + ".psi" or not re.fullmatch(r"[A-Za-z0-9_-]+", e["name"]):
            refuse("%s: the entry '%s' names the file '%s'" % (short(path), e["name"], e["file"]))
        if e["name"] in by_name:
            refuse("%s names the package %s twice" % (short(path), e["name"]))
        by_name[e["name"]] = e
    return text, entries, by_name


def needs(entry):
    return [d["name"] for d in entry.get("depends") or []]


def all_needed(roots, by_name, also=None):
    """Every package the roots need, to the end. The second answer: what is
    needed and not there, each with the one that needs it."""
    also = also or {}
    found, missing, todo = [], [], [(r, None) for r in roots]
    while todo:
        name, by = todo.pop(0)
        if name in found or name in also:
            continue
        if name not in by_name:
            if (name, by) not in missing:
                missing.append((name, by))
            continue
        found.append(name)
        todo += [(n, name) for n in needs(by_name[name])]
    return found, missing


def handles(tool, paths):
    """The IPFS handle of each file, as `psibase files id` says it."""
    try:
        ran = subprocess.run([tool, "files", "id"] + paths, capture_output=True, text=True,
                             timeout=600)
    except (OSError, subprocess.TimeoutExpired) as e:
        refuse("%s could not be run (%s)" % (short(tool), e))
    lines = ran.stdout.splitlines()
    if ran.returncode != 0 or len(lines) != len(paths):
        refuse("`%s files id` did not give a handle for each file (status %d): %s"
               % (short(tool), ran.returncode, ran.stderr.strip()[-300:]))
    got = {}
    for line, path in zip(lines, paths):
        handle, _, of = line.partition("  ")
        if len(handle) != 59 or of != path:
            refuse("`%s files id` said of %s: %s" % (short(tool), short(path), line[:200]))
        got[path] = handle
    return got


def sdk_packages(by_name):
    """Only the tested, formula-pinned Git trees belong in the network set."""
    runpy.run_path(os.path.join(HERE, "check-versions.py"))["check"]()
    with open(os.path.join(TOP, "formula.toml"), "rb") as f:
        required = [a for a in tomllib.load(f)["account"] if a["source"].startswith("apps/")]
    check_rust = runpy.run_path(os.path.join(HERE, "check-rust-services.py"))["check"]
    check_rust([os.path.join(TOP, "fuel")])
    playground = runpy.run_path(os.path.join(HERE, "playground.py"))
    receipt = os.path.join(OUT, "playground-build.json")
    if not os.path.isfile(receipt):
        refuse("missing SDK test receipts. Run python3 -I tools/playground.py build")
    with open(receipt, encoding="utf-8") as f:
        tested = json.load(f)
    recipe = playground["recipe"]()
    reports = tested.get("apps", {})
    if (tested.get("recipe") != recipe or tested.get("psibase") != pinned_commit()
            or set(reports) != {a["account"] for a in required}):
        refuse("the SDK package inputs changed. Run python3 -I tools/playground.py build")
    identity = runpy.run_path(os.path.join(HERE, "app_package.py"))["identity"]
    apps = []
    for app in required:
        account, source, pin = app["account"], app["source"], app["pin"]
        if (not re.fullmatch(r"[a-z][a-z0-9-]*", account)
                or not re.fullmatch(r"apps/[a-z0-9-]+", source)
                or git("ls-tree", "HEAD", source) != f"160000 commit {pin}\t{source}"
                or git("-C", source, "rev-parse", "HEAD") != pin
                or git("-C", source, "status", "--porcelain")):
            refuse(f"{source} must be a clean gitlink at {pin}")
        state = reports[account]
        if (state.get("formula") != app or state.get("commit") != pin or not state.get("passed")):
            refuse(f"{account} has not passed its tests at {pin}")
        for folder, ext in (("accounts", ".from"), ("playground", ".json"), ("playground", ".psi")):
            path = os.path.join(OUT, folder, account + ext)
            if (not os.path.isfile(path) or os.path.islink(path)
                    or sha256_of(path) != state.get(account + ext)):
                refuse(f"stale or missing {short(path)}. Run python3 -I tools/playground.py build")
        playground["check_files"](app)
        playground["resolved_source"](app)
        name, version = identity(app)
        meta, _ = meta_text(path)
        item = json.loads(meta)
        if (name in by_name or item.get("name") != name or item.get("version") != version
                or account not in item.get("accounts", [])):
            refuse(f"{short(path)}: wrong package identity for {account} at {pin}")
        apps.append((name, account, path, state[account+".psi"], meta, pin))
    return apps


def network_brand(home):
    """Use the very assets built by Home. A cached set needs no Vite or PSIO compiler."""
    with open(os.path.join(TOP, "home/ui/src/network-brand.json"), encoding="utf-8") as f:
        name = json.load(f)["network"]
    if not re.fullmatch(r"[a-z][a-z0-9]{0,9}", name):
        refuse("invalid branding account name")
    with zipfile.ZipFile(home) as z:
        def asset(file, limit):
            path = "site/home/" + file
            if path in z.namelist():
                data = z.read(path)
            elif path + ".br" in z.namelist():
                data = subprocess.run(["brotli", "-dc"], input=z.read(path + ".br"),
                                      check=True, stdout=subprocess.PIPE).stdout
            else:
                refuse(f"Home.psi lacks {file}. Rebuild Home before assembling the set")
            if not 0 < len(data) <= limit:
                refuse(f"invalid size for {file} in Home.psi")
            return data
        logo = asset("psinet.png", 32768)
        profile = asset("network-profile.pjson", 16384)
    if not logo.startswith(b"\x89PNG\r\n\x1a\n"):
        refuse("expected a PNG network logo in Home.psi")
    return name, logo, profile


def psi_icon(token, logo):
    """The installer represents the binary PackageHandle as hex in its action script."""
    if type(token) is not int or not 0 < token < 2**32:
        refuse("expected the positive token number returned for psi")
    # Branding.setLogo stores a single raw chunk (the same 32 KiB limit).
    # This is CIDv1, raw, sha2-256. Playground checks against psibase files id.
    if not 0 < len(logo) <= 32768:
        refuse("expected one network logo chunk")
    handle = bytes.fromhex("01551220") + hashlib.sha256(logo).digest()
    return dict(sender="psi", service="tokens", method="setIcon",
                data=dict(token_id=token, handle=handle.hex()))


def branding_actions(home, *, initial=True, psi_token=None):
    name, logo, profile = network_brand(home)
    # Short names require approval by Accounts in the same transaction.
    # Branding.setLogo stores the logo in Files. The pinned Config and
    # Tokens clients also ask Branding.logo, which still reads Sites.
    # Byte vectors in a package's script are hex in the installer only.
    reserve = [
        dict(sender="accounts", service="accounts", method="preapproveAcc", data={"name": name}),
        dict(sender="branding", service="branding", method="setNetworkName", data={"name": name}),
    ] if initial else []
    # A revision on a running chain needs no new account or network name.
    # Signal the checked logo/profile pair on the same block via Sites.
    actions = reserve + [
        dict(sender="branding", service="branding", method="setLogo", data={"content": logo.hex()}),
        dict(sender="branding", service="branding", method="setProfile", data={"document": profile.hex()}),
        dict(sender="branding", service="sites", method="storeSys",
             data=dict(path="/network_logo", contentType="image/png", contentEncoding=None,
                       content=logo.hex())),
    ]
    if psi_token is not None:
        actions.append(psi_icon(psi_token, logo))
    return actions


# Only these reviewed files may join a platform package. The shared
# moderation code executes on the origin of each app that imports it.
SITE_ASSETS = {
    "MultiAuth": {
        "site/auth-multi/appstore/img/icon.svg": "branding/shared-accounts.svg",
    },
    "CommonApi": {
        "site/common-api/common/civility.js": "apps/civility/common/civility.js",
        "site/common-api/common/civility.css": "apps/civility/common/civility.css",
        "site/common-api/common/veil.js": "apps/veil/common/veil.js",
        **{"site/common-api/common/veil/" + n: "apps/veil/common/veil/" + n
           for n in ("engine.mjs", "formats.mjs", "inference.mjs", "policy.mjs", "worker.mjs")},
    },
}


APP_NAMES = "home/ui/src/app-catalog.json"


def tokens_metadata(package, kind):
    """Align the two named listing documents and the Store's install and boot defaults.
    Work only on the set's verified copy. Never modify a service, UI bundle, icon or init.
    """
    with open(os.path.join(TOP, APP_NAMES), encoding="utf-8") as f:
        title = json.load(f)["names"]["tokens"]
    profile = "site/tokens/listing/profile.json.br"
    about = "site/tokens/listing/appstore/listing.md.br"
    members = {profile, about} if kind == "Tokens" else {"script/postinstall.json", "script/postboot.json"}
    compress = runpy.run_path(os.path.join(HERE, "app_package.py"))["compress"]
    output = io.BytesIO()
    with zipfile.ZipFile(package) as src, zipfile.ZipFile(output, "w") as dst:
        if any(src.namelist().count(path) != 1 for path in members):
            refuse(f"review {kind}: Tokens listing members changed")
        for item in src.infolist():
            path = item.filename
            data = src.read(item)
            if path in members and kind == "AppStore":
                actions = json.loads(data)
                rows = [a["data"] for a in actions if a.get("sender") == "tokens" and
                        a["service"] == "appstore" and a["method"].lower() == "listifready"]
                if len(rows) != 1 or rows[0]["folder"] != "/site/listing" or rows[0]["name"] != "Wallet":
                    refuse(f"review the Tokens seed in {path}")
                rows[0]["name"] = title
                data = json.dumps(actions, separators=(",", ":")).encode()
            elif path in members:
                raw = subprocess.check_output(["brotli", "-dc"], input=data)
                if path == profile:
                    card = json.loads(raw)
                    if card["name"] != "Wallet":
                        refuse("review the Tokens profile")
                    card["name"] = title
                    raw = json.dumps(card, separators=(",", ":")).encode()
                else:
                    heading, sep, body = raw.partition(b"\n")
                    if heading != b"# Wallet" or not sep:
                        refuse("review the Tokens listing heading")
                    raw = b"# " + title.encode() + sep + body
                data = compress(raw)
                if data == raw:
                    refuse(f"{path} no longer compresses")
            dst.writestr(item, data)
    with open(package, "wb") as f:
        f.write(output.getvalue())


def add_site_assets(package, additions):
    """Work on a verified copy. Refuse collisions with files in a newer base."""
    compress = runpy.run_path(os.path.join(HERE, "app_package.py"))["compress"]
    with zipfile.ZipFile(package, "a") as z:
        paths = {name.removesuffix(".br").lower() for name in z.namelist()}
        for dest, source in sorted(additions.items()):
            if dest.lower() in paths:
                refuse(f"base already provides {dest}. Review network assets")
            paths.add(dest.lower())
            path = os.path.join(TOP, source)
            if os.path.islink(path) or not os.path.isfile(path):
                refuse(f"expected a regular asset at {source}")
            with open(path, "rb") as f:
                raw = f.read()
            encoded = compress(raw)
            name = dest + (".br" if len(encoded) < len(raw) else "")
            z.writestr(zipfile.ZipInfo(name), encoded)


def base_listings():
    """A reviewed listing for a base package, sourced from a pinned app repository."""
    with open(os.path.join(TOP, "formula.toml"), "rb") as f:
        rows = tomllib.load(f)["base"]
    result = {}
    for row in rows:
        if "source" not in row:
            continue
        name, source, pin = row["package"], row["source"], row["pin"]
        if (not re.fullmatch(r"[a-z][a-z0-9-]*", row["account"])
                or not re.fullmatch(r"apps/[a-z0-9-]+", source)
                or not re.fullmatch(r"[0-9a-f]{40}", pin)
                or git("ls-tree", "HEAD", source) != f"160000 commit {pin}\t{source}"
                or git("-C", source, "rev-parse", "HEAD") != pin
                or git("-C", source, "status", "--porcelain")):
            refuse(f"expected clean listing source {source} at {pin}")
        result[name] = row
    return result


LISTING_FILES = ("profile.json", "appstore/listing.md", "appstore/img/icon.svg")


def attach_listing(package, row):
    """Keep the platform's service, verifier, plugin and pages together.
    Both installation paths publish the same listing after App Store is ready.
    """
    account = row["account"]
    additions = {f"site/{account}/listing/{leaf}": row["source"] + "/" + leaf for leaf in LISTING_FILES}
    add_site_assets(package, additions)
    with open(os.path.join(TOP, row["source"], "profile.json"), "rb") as f:
        profile = json.load(f)
    listing = dict(folder="/site/listing", name=profile["name"], line=profile["summary"],
                   category=profile["category"])
    action = dict(sender=account, service="appstore", method="listIfReady", data=listing)
    scripts = ("script/postinstall.json", "script/postboot.json")
    output = io.BytesIO()
    with zipfile.ZipFile(package) as src, zipfile.ZipFile(output, "w") as dst:
        meta = json.loads(src.read("meta.json"))
        if (meta["name"] != row["package"] or account not in meta["accounts"]
                or "AppStore" in needs(meta)):
            refuse(f"review the listing for {account}: base package changed")
        meta["depends"].append(dict(name="AppStore", version="^0.29.0"))
        dst.writestr(zipfile.ZipInfo("meta.json"), json.dumps(meta, separators=(",", ":")))
        for item in src.infolist():
            if item.filename not in (*scripts, "meta.json"):
                dst.writestr(item, src.read(item))
        for path in scripts:
            actions = json.loads(src.read(path)) if path in src.namelist() else []
            if any(a["service"] == "appstore" for a in actions):
                refuse(f"review existing App Store action in {path}")
            dst.writestr(zipfile.ZipInfo(path), json.dumps(actions + [action], separators=(",", ":")))
    with open(package, "wb") as f:
        f.write(output.getvalue())


def network_archive(meta, store, home, featured=()):
    """Network choices applied once after all packages have run."""
    with zipfile.ZipFile(store) as z:
        initial = json.loads(z.read("script/postinstall.json"))
    groups = [a["data"]["apps"] for a in initial
              if a["service"] == "appstore" and a["method"].lower() == "initpreadded"]
    if len(groups) != 1 or groups[0].count("vserver") != 1 or "fuel" in groups[0]:
        refuse("the base App Store changed its defaults; review the Resources choice")
    apps = ["fuel" if a == "vserver" else a for a in groups[0]]
    actions = [
        dict(sender="appstore", service="appstore", method="setPreAdded", data={"apps": apps}),
        dict(sender="vserver", service="appstore", method="unlist", data={}),
    ]
    actions += branding_actions(home)
    actions.append(dict(sender="http", service="http", method="setFrontPage", data={"app": "www"}))
    if featured:
        actions.append(dict(sender="appstore", service="appstore", method="setFeatured",
                            data={"apps": list(featured)}))
    result = io.BytesIO()
    with zipfile.ZipFile(result, "w") as z:
        z.writestr(zipfile.ZipInfo("meta.json"), meta.encode("utf-8"))
        z.writestr(zipfile.ZipInfo("script/postboot.json"), json.dumps(
            actions, separators=(",", ":")).encode("utf-8"))
    return result.getvalue()


def fingerprint(source):
    """Ignore unrelated source commits. Bind the set to its actual inputs."""
    parts = [os.path.join(TOP, file) for file in ("formula.toml", "psibase.lock", "tools/set-folder.py", APP_NAMES)]
    parts += [os.path.join(source, "index.json"), os.path.join(HERE, "client-sites.py"),
              os.path.join(OUT, "client-sites", "receipt.json")]
    parts.extend(os.path.join(TOP, row["source"], leaf)
                 for row in base_listings().values() for leaf in LISTING_FILES)
    parts.extend(os.path.join(TOP, path) for group in SITE_ASSETS.values() for path in group.values())
    return hashlib.sha256("".join(map(sha256_of, parts)).encode()).hexdigest()


def formula_packages(kind="account"):
    """The tables of formula.toml of one kind that are also made into a
    package: (the package's name, the account, its source folder).
    `account`: an account whose service psinet builds. `site`: a site
    psinet holds a copy of, whose package stands in the place of the
    base's package of the same name. `base`: a package of the base that
    psinet's set names besides (it has a name, and no account or folder
    here)."""
    with open(os.path.join(TOP, "formula.toml"), "rb") as f:
        tables = tomllib.load(f).get(kind, [])
    if kind == "native":
        return [(name, t["account"], t["source"]) for t in tables for name in t["packages"]]
    return [(t["package"], t.get("account", ""), t.get("source", "")) for t in tables
            if "package" in t]


def git(*args):
    env = dict(os.environ, GIT_OPTIONAL_LOCKS="0")
    ran = subprocess.run(["git", "-C", TOP] + list(args), capture_output=True, text=True,
                         env=env, timeout=120)
    return ran.stdout.strip() if ran.returncode == 0 else ""


def pinned_commit():
    with open(os.path.join(TOP, "psibase.lock"), "rb") as f:
        return tomllib.load(f)["pin"]["commit"]


def own_package(name, account, source, by_name, in_place=False):
    """A package of psinet's own tree, looked at: (file, sha256, meta, tree).
    `in_place`: it stands in the place of the base's package of its name."""
    file = os.path.join(OUT, "packages", name + ".psi")
    note = os.path.join(OUT, "packages", name + ".from")
    first = "First: sh tools/accounts.sh %s; sh tools/package.sh %s" % (account, account)
    if source == "invite":
        first = "First: python3 -I tools/invite.py"
    if name == "Www":
        first = "First: python3 -I tools/landing.py"
    if in_place:
        first = "First: sh tools/site-package.sh %s" % account
        if name not in by_name:
            refuse("the base's folder holds no package %s: psinet's site %s has nothing to "
                   "take the place of" % (name, account))
    elif name in by_name:
        refuse("the base's folder holds a package %s already: it is a set folder of psinet's, "
               "not the base's" % name)
    if not os.path.isfile(file) or not os.path.isfile(note):
        refuse("there is no %s with its note. %s" % (short(file), first))
    said = {}
    with open(note, encoding="utf-8") as f:
        for line in f:
            key, _, value = line.rstrip("\n").partition(" ")
            said[key] = value
    if source == "invite" and said.get("inputs") != runpy.run_path(os.path.join(HERE, "invite.py"))["inputs"]():
        refuse("The Invite build inputs changed. " + first)
    if name == "Www" and said.get("inputs") != runpy.run_path(os.path.join(HERE, "landing.py"))["inputs"]():
        refuse("The landing page kit or Home branding changed. " + first)
    digest = sha256_of(file)
    if (said.get("package") != name or said.get("account") != account
            or said.get("source") != source or said.get("against") != pinned_commit()
            or (in_place and by_name[name]["sha256"] not in said.get("in-place-of", ""))):
        refuse("%s is not the expected package at this pin. %s" % (short(note), first))
    if said.get("sha256", "").split(" ")[0] != digest:
        refuse("%s is not the file its note describes. %s" % (short(file), first))
    tree = git("rev-parse", "HEAD:" + source)
    if not tree or said.get("tree") != tree or git("status", "--porcelain", "--", source):
        refuse("%s was made of the tree %s; psinet's commit holds %s for %s/ now, or the "
               "folder has a change that is not committed. %s"
               % (short(file), said.get("tree"), tree or "none", source, first))
    meta, _ = meta_text(file)
    if json.loads(meta).get("name") != name:
        refuse("%s says it is the package %s" % (short(file), json.loads(meta).get("name")))
    return file, digest, meta, tree


def guest_supervisor(supervisor, accounts):
    """Produce the signed-out picture route from the two checked packages.

    The public broker cannot use /proxy before login. Give it the identical
    Brotli stream, so both paths name the same Files object. Reproduce the
    complete archive for verification, including its original members.
    """
    with zipfile.ZipFile(accounts) as src:
        path = "site/accounts/client/client-plugin.wasm.br"
        if src.namelist().count(path) != 1:
            refuse("expected one Accounts client plugin")
        guest = src.read(path)
    with open(supervisor, "rb") as f:
        result = io.BytesIO(f.read())
    with zipfile.ZipFile(result, "a") as dest:
        stem = "site/supervisor/guest/accounts.wasm"
        if any(p == stem or p.startswith(stem + ".") for p in dest.namelist()):
            refuse("the pinned Supervisor already has an Accounts guest plugin")
        dest.writestr(zipfile.ZipInfo(stem + ".br"), guest)
    return result.getvalue()


def make(source_given, tool):
    source = os.path.realpath(source_given)
    if not os.path.isdir(source):
        refuse("%s is not a folder" % source_given)
    for mine in (MADE, os.path.join(OUT, "set.before"), os.path.join(OUT, "tmp")):
        if (source + os.sep).startswith(mine + os.sep):
            refuse("%s is below %s, where this tool writes" % (source_given, short(mine)))
    if not (os.path.isfile(tool) and os.access(tool, os.X_OK)):
        refuse("there is no program %s (it says a file's IPFS handle). First: sh tools/build.sh,"
               " or name the `psibase` tool as the second argument" % short(tool))

    # ---- everything is looked at first; nothing is written yet ----
    index_text, entries, by_name = read_index(source)
    if SET not in by_name:
        refuse("the index of %s names no package %s" % (source_given, SET))
    # The packages of the base that psinet's set names besides.
    added = [name for name, _, _ in formula_packages("base")]
    lacking = [n for n in added if n not in by_name]
    if lacking:
        refuse("formula.toml names %d package(s) of the base for psinet's set ([[base]]) that "
               "the index of %s does not hold:" % (len(lacking), source_given), lacking)
    for name in added:
        if added.count(name) > 1 or name == SET:
            refuse("formula.toml names the package %s twice ([[base]])" % name)
        if name in needs(by_name[SET]):
            refuse("the base's %s names the package %s itself: its table [[base]] in "
                   "formula.toml adds nothing, take it out" % (SET, name))
    own = [(name, account) + own_package(name, account, src, by_name)
           for name, account, src in formula_packages()]
    own += [(name, account) + own_package(name, account, src, by_name)
            for name, account, src in formula_packages("native")]
    if not own:
        refuse("formula.toml names no account with a package: there is nothing of psinet's "
               "to put in the set")
    if formula_packages("page") != [("Www", "www", "www")]:
        refuse("Psinet needs the www landing page")
    own += [(name, account) + own_package(name, account, src, by_name)
            for name, account, src in formula_packages("page")]
    sdk = sdk_packages(by_name)
    own += sdk
    own_names = {o[0]: o for o in own}
    if "AuthAny" in own_names:
        refuse("AuthAny is reserved for unsigned local tests")
    if len(own_names) != len(own):
        refuse("two installed apps have the same package name")
    of_base_set, missing = all_needed([SET], by_name)
    of_set, lacking = all_needed([SET] + added, by_name)
    missing += [m for m in lacking if m not in missing]
    # The sites of psinet's own, each in the place of the base's package.
    placed = [(name, account) + own_package(name, account, src, by_name, in_place=True)
              for name, account, src in formula_packages("site")]
    for name, account, file, _, meta, _ in placed:
        if name in own_names or name == SET or name in added:
            refuse("formula.toml names the package %s twice" % name)
        base_meta_of, _ = meta_text(os.path.join(source, name + ".psi"))
        if meta != base_meta_of:
            refuse("%s says something else of itself than the base's %s.psi does: in the place "
                   "of the base's it would change what the set needs or makes" % (short(file), name),
                   ["psinet's: %s" % meta, "the base's: %s" % base_meta_of])
        if name not in of_set:
            refuse("the base's %s does not need the package %s: psinet's would stand in the "
                   "place of nothing in this set" % (SET, name))
    placed_names = {p[0]: p for p in placed}
    local_roots = [e["name"] for e in entries if e.get("scope") == "local"]
    of_node, lacking = all_needed(local_roots, by_name)
    missing += lacking
    own_needs = []
    for name, _, _, _, meta, _ in own:
        found, lacking = all_needed(needs(json.loads(meta)), by_name, own_names)
        own_needs += [n for n in found if n not in of_set and n not in own_needs]
        missing += [(n, by or name) for n, by in lacking]
    if missing:
        by_whom = {}
        for n, by in missing:
            by_whom.setdefault(n, [])
            if (by or "the set") not in by_whom[n]:
                by_whom[n].append(by or "the set")
        refuse("the index of %s lacks %d package(s) that are needed:"
               % (source_given, len(by_whom)),
               ["%s (needed by %s)" % (n, ", ".join(by)) for n, by in by_whom.items()])
    taken = [e["name"] for e in entries
             if e["name"] != SET and e["name"] not in placed_names
             and e["name"] in set(of_set + of_node + own_needs)]

    if "AuthAny" in taken:
        refuse("AuthAny cannot be part of the production package set")
    base_file = os.path.join(source, SET + ".psi")
    base_meta_text, members = meta_text(base_file)
    if members != ["meta.json"]:
        refuse("the base's %s.psi holds more than meta.json (%s): a package made here in its "
               "place would lose that" % (SET, ", ".join(members)))
    base_meta = json.loads(base_meta_text)
    if base_meta.get("services") or base_meta.get("accounts"):
        refuse("the base's %s names services or accounts of its own" % SET)

    paths = [os.path.join(source, n + ".psi") for n in taken + [SET]]
    absent = [short(p) for p in paths if not os.path.isfile(p)]
    if absent:
        refuse("the folder %s lacks %d file(s) its index names:" % (source_given, len(absent)),
               absent)
    handle = handles(tool, paths)
    wrong, same_bytes = [], 0
    for name, path in zip(taken + [SET], paths):
        e = by_name[name]
        digest = sha256_of(path)
        if digest != e["sha256"]:
            wrong.append("%s.psi: its sha256 is %s; the index says %s"
                         % (name, digest, e["sha256"]))
            continue
        text = entry_text(meta_text(path)[0], e["file"], digest, handle[path])
        if json.loads(text) != e:
            what = "the handle" if handle[path] != e["ipfs"] else "the meta.json inside it"
            wrong.append("%s.psi: the index says something else of it than the file does (%s)"
                         % (name, what))
        elif name != SET and text in index_text:
            same_bytes += 1
        by_name[name] = dict(e, _text=text)
    if wrong:
        refuse("%d file(s) of %s are not what its index describes:" % (len(wrong), source_given),
               wrong)

    # ---- the set's own package ----
    meta = dict(base_meta)
    meta["description"] = DESCRIPTION % (
        DESCRIPTION_BASE % ", ".join(added) if added else "") + (
        DESCRIPTION_SITES % ", ".join(p[0] for p in placed) if placed else "")
    meta["description"] += " Apps: " + ", ".join(o[1] for o in sdk) + "."
    meta["depends"] = (list(base_meta["depends"])
                       + [{"name": n, "version": "*"} for n in added]
                       + [{"name": o[0], "version": "*"} for o in own])
    meta["accounts"] = list(ACCOUNTS_NAMED)
    set_meta = json.dumps(meta, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(TOP, "formula.toml"), "rb") as f:
        formula = tomllib.load(f)
    featured = formula["store"]["featured"]
    listed = {a["account"] for a in formula["account"] if a.get("lists") == "yes"}
    if len(featured) > 4 or len(set(featured)) != len(featured) or not set(featured) <= listed:
        refuse("featured apps must be up to four distinct listed apps")
    set_bytes = network_archive(set_meta, os.path.join(source, "AppStore.psi"),
                                os.path.join(OUT, "packages", "Home.psi"), featured)

    # ---- written: beside its place first, put there when it is whole ----
    stamp = "%s.%d" % (time.strftime("%Y%m%d-%H%M%S"), os.getpid())
    work = os.path.join(OUT, "tmp", "set-folder." + stamp)
    folder = os.path.join(work, INSIDE)
    os.makedirs(folder)
    # Replace client files only, before updating the index and package handles.
    clients = runpy.run_path(os.path.join(HERE, "client-sites.py"))["clients"]()
    copies = [(os.path.join(source, n + ".psi"), n, by_name[n]["sha256"]) for n in taken
              if n + ".psi" not in clients]
    for filename, checksum in clients.items():
        name = filename.removesuffix(".psi")
        if name not in taken:
            refuse(f"missing client package {name} in the pinned base")
        copies.append((os.path.join(OUT, "client-sites", filename), name, checksum))
    copies += [(file, name, digest) for name, _, file, digest, _, _ in own + placed]
    for file, name, digest in copies:
        to = os.path.join(folder, name + ".psi")
        shutil.copyfile(file, to)
        if sha256_of(to) != digest:
            refuse("the copy %s is not the file it was copied from (what was written stays "
                   "in %s)" % (short(to), short(work)))
    augmented = {}
    listings = base_listings()
    supervisor = os.path.join(folder, "Supervisor.psi")
    assembled = guest_supervisor(supervisor, os.path.join(folder, "Accounts.psi"))
    with open(supervisor, "wb") as f:
        f.write(assembled)
    i = next(i for i, row in enumerate(placed) if row[0] == "Supervisor")
    name, account, path, _, meta, tree = placed[i]
    digest = sha256_of(os.path.join(folder, "Supervisor.psi"))
    placed[i] = placed_names[name] = name, account, path, digest, meta, tree
    for name in [*SITE_ASSETS, "Tokens", "AppStore", "Accounts", *listings]:
        if name not in taken:
            refuse(f"cannot attach assets to absent base package {name}")
        path = os.path.join(folder, name + ".psi")
        if name in listings:
            attach_listing(path, listings[name])
        elif name in SITE_ASSETS:
            add_site_assets(path, SITE_ASSETS[name])
        elif name in ("Tokens", "AppStore"):
            tokens_metadata(path, name)
        meta, _ = meta_text(path)
        augmented[name] = entry_text(meta, name + ".psi", sha256_of(path), handles(tool, [path])[path])
    set_file = os.path.join(folder, SET + ".psi")
    with open(set_file, "wb") as f:
        f.write(set_bytes)
    if meta_text(set_file) != (set_meta, ["meta.json", "script/postboot.json"]):
        refuse("%s does not read back as it was written" % short(set_file))
    set_digest = sha256_of(set_file)
    new_paths = [set_file] + [os.path.join(folder, o[0] + ".psi") for o in own + placed]
    handle = handles(tool, new_paths)
    texts = []
    for e in entries:  # in the order of the base's index, the set's own package in its place
        if e["name"] == SET:
            texts.append(entry_text(set_meta, SET + ".psi", set_digest, handle[set_file]))
        elif e["name"] in placed_names:  # psinet's, at the place of the base's
            _, _, _, digest, placed_meta, _ = placed_names[e["name"]]
            texts.append(entry_text(placed_meta, e["file"], digest,
                                    handle[os.path.join(folder, e["file"])]))
        elif e["name"] in augmented:
            texts.append(augmented[e["name"]])
        elif e["name"] in taken:
            texts.append(by_name[e["name"]]["_text"])
    for (name, _, _, digest, own_meta, _), path in zip(own, new_paths[1:]):
        texts.append(entry_text(own_meta, name + ".psi", digest, handle[path]))
    index = "[" + ",".join(texts) + "]"
    if len(json.loads(index)) != len(taken) + len(own) + len(placed) + 1:
        refuse("the index written does not read back as it was written")
    with open(os.path.join(folder, "index.json"), "w", encoding="utf-8") as f:
        f.write(index)

    in_set = [n for n in taken if n in of_base_set]
    in_added = [n for n in taken if n in of_set and n not in of_base_set]
    in_node = [n for n in taken if n in of_node]
    extra = [n for n in taken if n in own_needs]
    note = ["set %s" % SET, "inputs " + fingerprint(source),
            "psinet %s" % (git("rev-parse", "HEAD") or "unknown"),
            "base %s" % source,
            "base-index sha256 %s" % hashlib.sha256(index_text.encode("utf-8")).hexdigest(),
            "base-set %s.psi sha256 %s, needs %d packages"
            % (SET, by_name[SET]["sha256"], len(base_meta["depends"])),
            "copied %d: %d that the base's %s needs, %d of the node's own (scope local), "
            "%d more that psinet's own need" % (len(taken), len(in_set), SET, len(in_node),
                                                len(extra))]
    if added:
        note += ["named-besides %s (formula.toml, [[base]]): %d of the base's packages copied "
                 "for them: %s" % (", ".join(added), len(in_added), ", ".join(in_added))]
    note += ["own %s.psi sha256 %s (account %s, tree %s)" % (name, digest, account, tree)
             for name, account, _, digest, _, tree in own]
    note += ["in-place %s.psi sha256 %s (account %s, tree %s), where the base has sha256 %s"
             % (name, digest, account, tree, by_name[name]["sha256"])
             for name, account, _, digest, _, tree in placed]
    note += [f"added to {name}.psi: {', '.join(sorted(assets))}"
             for name, assets in SITE_ASSETS.items()]
    note += [f"Store listing in {name}.psi from {row['source']} at {row['pin']}"
             for name, row in listings.items()]
    note += [f"Client inputs {name} sha256 {checksum}" for name, checksum in clients.items()]
    note += [f"Tokens display name from {APP_NAMES}: Tokens.psi listing and AppStore.psi defaults"]
    note += ["made %s.psi sha256 %s, handle %s" % (SET, set_digest, handle[set_file]),
             "made-meta %s" % set_meta,
             "index %d entries, sha256 %s"
             % (len(texts), hashlib.sha256(index.encode("utf-8")).hexdigest()),
             "handles-by %s files id" % tool]
    with open(os.path.join(work, "FROM"), "w", encoding="utf-8") as f:
        f.write("\n".join(note) + "\n")

    if os.path.lexists(MADE):
        before = os.path.join(OUT, "set.before", stamp)
        os.makedirs(os.path.dirname(before), exist_ok=True)
        os.rename(MADE, before)
        say("the folder before is now %s" % short(before))
    os.rename(work, MADE)

    say("the base: %s (%d packages in its index)" % (source_given, len(entries)))
    say("copied %d packages: %d that the base's %s needs, %d of the node's own, %d more that "
        "psinet's own need" % (len(taken), len(in_set), SET, len(in_node), len(extra)))
    if added:
        say("    and %d for the packages formula.toml NAMES BESIDES ([[base]]: %s): %s"
            % (len(in_added), ", ".join(added), ", ".join(in_added) or "none"))
    say("each copy has the sha256, the meta.json and the handle the base's index says of it;")
    say("    %d of their %d entries in the new index are byte for byte the base's own"
        % (same_bytes, len(taken)))
    for name, account, _, digest, _, tree in own:
        say("psinet's own: %s.psi (the account %s, tree %s)" % (name, account, tree[:12]))
    for name, account, _, digest, _, tree in placed:
        say("psinet's own, IN THE PLACE OF THE BASE'S: %s.psi (the account %s, tree %s); it says "
            "of itself what the base's says, and the base's file is not in the folder"
            % (name, account, tree[:12]))
    say("made: %s.psi, %d bytes: the base's %d packages and %s; the account(s) %s"
        % (SET, len(set_bytes), len(base_meta["depends"]),
           ", ".join(added + [o[0] for o in own]), ", ".join(ACCOUNTS_NAMED)))
    say("      sha256 %s" % set_digest)
    say("%s: %d packages and index.json" % (short(os.path.join(MADE, INSIDE)), len(texts)))
    say("what it was made of: %s" % short(os.path.join(MADE, "FROM")))
    say("to boot a test chain from it: sh tools/boot.sh")


def check():
    folder = os.path.join(MADE, INSIDE)
    if not os.path.isfile(os.path.join(folder, "index.json")):
        refuse("there is no set folder (%s). First: python3 -I tools/set-folder.py <folder of "
               "the base's packages>" % short(folder))
    _, entries, by_name = read_index(folder)
    wrong = []
    for e in entries:
        path = os.path.join(folder, e["file"])
        if not os.path.isfile(path) or os.path.islink(path):
            wrong.append("%s is not there as a plain file" % e["file"])
        elif sha256_of(path) != e["sha256"]:
            wrong.append("%s does not have the sha256 the index says" % e["file"])
        wrong += ["%s needs %s, which is not in the folder" % (e["name"], n)
                  for n in needs(e) if n not in by_name]
    listed = {e["file"] for e in entries} | {"index.json"}
    wrong += ["%s is in the folder and not in its index" % f
              for f in sorted(os.listdir(folder)) if f not in listed]
    source = os.path.join(OUT, "cache", pinned_commit(), INSIDE)
    with open(os.path.join(MADE, "FROM"), encoding="utf-8") as f:
        lines = f.read().splitlines()
    if "inputs " + fingerprint(source) not in lines:
        wrong.append("the formula, base index or set builder changed. Rebuild the set")
    index_digest = sha256_of(os.path.join(folder, "index.json"))
    if f"index {len(entries)} entries, sha256 {index_digest}" not in lines:
        wrong.append("the index differs from its build receipt")
    runpy.run_path(os.path.join(HERE, "client-sites.py"))["clients"]()
    base = read_index(source)[2]
    expected = sdk_packages(base)
    for kind in ("account", "site", "page", "native"):
        for name, account, src in formula_packages(kind):
            expected.append((name, account) + own_package(name, account, src, base, kind == "site"))
    for name, account, original, digest, _, tree in expected:
        if name == "Supervisor":
            # Never derive the expected bytes from the assembled set itself.
            client = os.path.join(OUT, "client-sites", "Accounts.psi")
            digest = hashlib.sha256(guest_supervisor(original, client)).hexdigest()
        if (by_name.get(name, {}).get("sha256") != digest
                or not any(f"{name}.psi sha256 {digest} (account {account}, tree {tree})" in line for line in lines)):
            wrong.append(f"{name} is not the current tested package")
    if "AuthAny" in by_name:
        wrong.append("AuthAny belongs only in unsigned local tests")
    if SET not in by_name:
        wrong.append("the index names no package %s" % SET)
    if wrong:
        refuse("%s is not what its index says:" % short(folder), wrong)
    say("%s: %d packages, each as index.json says; every package a package needs is there"
        % (short(folder), len(entries)))


def main(args):
    usage = ("usage: python3 -I tools/set-folder.py <folder of the base's packages> "
             "[<psibase>]   |   check   |   branding-update Home.psi [psi-id]   |   psi-icon Home.psi psi-id")
    if len(args) == 1 and args[0] == "check":
        check()
    elif len(args) in (2, 3) and args[0] in ("branding-update", "psi-icon"):
        token = None
        if len(args) == 3:
            if not re.fullmatch(r"[1-9][0-9]{0,9}", args[2]):
                refuse("expected the token number returned for psi")
            token = int(args[2])
        if args[0] == "psi-icon":
            result = psi_icon(token, network_brand(args[1])[1])
        else:
            result = branding_actions(args[1], initial=False, psi_token=token)
        print(json.dumps(result, separators=(",", ":")))
    elif 1 <= len(args) <= 2 and not args[0].startswith("-"):
        tool = os.path.realpath(args[1]) if len(args) == 2 else os.path.join(
            OUT, "cache", pinned_commit(), "rust", "release", "psibase")
        make(args[0], tool)
    else:
        refuse(usage)


if __name__ == "__main__":
    main(sys.argv[1:])
