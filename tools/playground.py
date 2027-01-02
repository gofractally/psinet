#!/usr/bin/env python3
"""Build psinet’s production package set and verify it on a disposable local chain."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import runpy
import time
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import socket
import shutil
import subprocess
import sys
import tempfile
import tomllib
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "out"
SOCKET = OUT / "chain/psinet-first/socket"
HOST = os.environ.get("PSINET_HOST", "devchain.localhost")
PORT = os.environ.get("PSINET_PORT", "8793")
SIGN_IN = os.environ.get("PSINET_SIGN_IN", "")
sdk_release = runpy.run_path(str(ROOT/"tools/sdk-release.py"))["sdk_release"]


def sdk_host():
    system = os.uname()
    match system.sysname, system.machine:
        case "Darwin", "arm64":
            return "macos-arm64"
        case "Linux", "x86_64":
            return "linux-x86_64"
        case "Linux", "aarch64":
            return "linux-arm64"
        case _:
            raise SystemExit(f"No locked SDK for {system.sysname} {system.machine}")


# The release psinet.lock names, which must name a program for this machine.
SDK_NAME = "psidk-" + sdk_release(ROOT/"psinet.lock", sdk_host())
SDK = OUT / "sdk-work" / SDK_NAME / "sdk/psidk"
SDK_TOOL = OUT / "sdk" / f"{SDK_NAME}-{sdk_host()}" / "psidk"


PACKAGES = OUT / "playground"
BUILD = OUT / "playground-build.json"
LIVE = OUT / "playground-live.json"
deps = runpy.run_path(str(ROOT/"tools/app-deps.py"))
pack = runpy.run_path(str(ROOT/"tools/app_package.py"))["build_package"]


def require(ok, message):
    if not ok:
        raise SystemExit("playground: " + message)


def run(*args, **kw):
    # Source checks and nested example suites must see the exact compiler
    # selected by the recipe, even if the shell has another SDK installed.
    if args[0] == SDK:
        kw["env"] = dict(os.environ, PSIDK_HOME=str(SDK.parent))
    kw.setdefault("check", True)
    return subprocess.run(args, **kw)


def git(*args):
    return run("git", *args, stdout=subprocess.PIPE, text=True).stdout.strip()


def read(path):
    return json.loads(path.read_bytes())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def recipe():
    # Validation, documentation and host configuration changes do not
    # invalidate the app compiler cache. Tests and provider checks run again.
    return {f: digest((ROOT/f).read_bytes()) for f in (
        "psinet.lock", "platform.lock", "tester.lock", "tools/accounts.sh", "tools/sdk-release.py", "tools/app-deps.py",
        "tools/tester.py", "tools/check-rust-services.py", "tools/app_package.py")}


def build_toolchain():
    """Find installed prerequisites when the calling shell has no build setup."""
    # Match Psibase CI. Newer wasi-libc headers have already changed
    # which declarations the tester gets from <fcntl.h>.
    files = tomllib.loads((ROOT/"psinet.lock").read_text())["file"]
    wasi = [f for f in files if f["name"].startswith("wasi-sdk-") and f["host"] == sdk_host()]
    require(len(wasi) == 1, "expected a single locked WASI SDK for this host")
    archive, folder = wasi[0]["name"], wasi[0]["unpack"]
    prefix = OUT/folder/Path(archive).name.removesuffix(".tar.gz")
    require(os.access(prefix/"bin/clang", os.X_OK), f"missing WASI compiler at {prefix}")
    os.environ["WASI_SDK_PREFIX"] = str(prefix)
    if sys.platform != "darwin" or not shutil.which("brew"):
        return
    if shutil.which("node"):
        version = run("node", "--version", text=True, stdout=subprocess.PIPE).stdout.strip()
        if re.fullmatch(r"v(22|23|24)\..+", version):
            return
    prefix = Path(run("brew", "--prefix", text=True, stdout=subprocess.PIPE).stdout.strip())
    for major in (24, 22):
        folder = prefix/"opt"/f"node@{major}"/"bin"
        if os.access(folder/"node", os.X_OK):
            os.environ["PATH"] = str(folder) + os.pathsep + os.environ["PATH"]
            print(f"Using Node.js from {folder}", flush=True)
            break


def prepare_platform(platform, pin, cache, source):
    # Only a cache miss with no explicit source permits rebuilding. Never
    # mask damaged cache contents, a bad source or a mismatched release.
    installed = cache/"platforms-v1"/platform["handle"]
    present = False
    if source is not None or installed.exists() or installed.is_symlink():
        present = deps["platform_location"](platform, cache, source or cache)
    run("sh", "tools/accounts.sh", "--install-sdk")
    run(SDK, "doctor")
    # The pin's sources and its PSIO, whether or not the platform is compiled
    # here: check_platform_sources reads PSIO's folders from that checkout, and
    # a checkout handed both caches would otherwise never have fetched it.
    run("sh", "tools/build.sh", "page-sources")
    if not present:
        if source is None:
            # The platform is every library of Psibase an app links, built
            # from the pin by tools/platform/build.mjs. What it makes is
            # installed only if it is the platform that platform.lock names.
            print(f"Building platform {platform['handle']} from Psibase {pin}", flush=True)
            with tempfile.TemporaryDirectory(dir=SDK.parent.parent) as scratch:
                output = Path(scratch)/"platform"
                run("node", "--stack-size=12288", ROOT/"tools/platform/build.mjs",
                    SDK.parent, ROOT/"psibase", pin, OUT/"src"/pin/"external/psio",
                    OUT/"fetched/crates", output, "--expect", ROOT/"platform.lock")
                run(SDK, "platform", "install", ROOT, "--source", output)
        else:
            run(SDK, "platform", "install", ROOT, "--source", source)
    run(SDK, "platform", "check", ROOT)


def prepare_tester():
    # The tester of the pin with the pin's packages, and psinet's own where a
    # suite names one, for the apps' Rust tests of a chain. What is made is
    # installed only if tester.lock names it.
    runpy.run_path(str(ROOT/"tools/tester.py"))["install"](SDK)


def base_packages(pin):
    # The pin's packages the chain is made of and those the tester holds are
    # files of the same sources, and not always the same files: the receipt
    # says where each came from.
    manifest = (OUT/"cache"/pin/"MANIFEST").read_text().splitlines()
    chain, = (line.removeprefix("packages ") for line in manifest if line.startswith("packages "))
    tester, = (f for f in tomllib.loads((ROOT/"psinet.lock").read_text())["file"]
               if f["name"].startswith("tester-packages-"))
    return {"chain": chain, "tester": f"{tester['name']} of psinet.lock, sha256 {tester['sha256']}"}


def check_platform_sources(platform, pin, cache):
    # What the installed platform says it is made of, held to the pin and to
    # the recipe here: the git id of each folder it was compiled from and
    # the recipe. Nothing is compiled. A platform of another
    # commit's sources, or of another recipe, is refused by name, whether it
    # was built here, supplied or found in the cache.
    record = read(cache/"platforms-v1"/platform["handle"]/"abi.json")["compatibility"]
    again = "build the platform again (tools/platform) and put its platform.lock at the root"
    for name, repo, at in (("psibase", ROOT/"psibase", pin), ("psio", OUT/"src"/pin/"external/psio", "HEAD")):
        for folder, tree in record["source"][name]["trees"].items():
            require(git("-C", repo, "rev-parse", "--verify", f"{at}:{folder}") == tree,
                    f"platform.lock names a platform of another {name} {folder}: {again}")
    item = record["recipe"]["file"]
    require(digest((ROOT/item["path"]).read_bytes()) == item["sha256"],
            f"platform.lock names a platform of another {item['path']}: {again}")


def prepare_providers(apps, links):
    # Only build/run may fetch. Never pass a location from a lock to Git.
    projects = [ROOT/app["source"] for app in apps]
    missing = deps["missing"](ROOT, projects, SDK.parent.parent/"providers", links)
    for repo, revision in missing:
        if not (repo/".git").exists():
            path = str(repo.relative_to(ROOT))
            require(path in links, f"missing provider gitlink {path}")
            run("git", "submodule", "update", "--init", "--depth", "1", "--", path)
            require(git("-C", repo, "rev-parse", "HEAD") == links[path], f"wrong pin for {path}")
        if not deps["available"](repo, revision):
            run("git", "--no-replace-objects", "-C", repo, "fetch", "--no-tags",
                "--no-recurse-submodules", "--depth=1", "origin", revision)
            require(deps["available"](repo, revision), f"missing provider commit {revision}")
            run("git", "-C", repo, "update-ref", "refs/psinet/providers/"+revision, revision)


def inputs(prepare):
    require(not git("status", "--porcelain", "--ignore-submodules=none"),
            "start with a clean checkout, including submodules")
    formula = tomllib.loads(Path("formula.toml").read_text())
    apps = [a for a in formula["account"] if a["source"].startswith("apps/")]
    declared = formula["account"] + formula["catalog"]["account"] + formula["native"]
    require(len(set(a["account"] for a in declared)) == len(declared), "duplicate profile account")
    links = {p: info.split()[2] for row in git("ls-tree", "-r", "HEAD", "apps").splitlines()
             for info, p in [row.split("\t", 1)] if info.startswith("160000 ")}
    for app in declared:
        src = app["source"]
        if src.startswith("apps/"):
            require(links.get(src) == app["pin"], f"stale pin for {src}")
    require(apps, "empty Playground profile")
    pin = tomllib.loads(Path("psibase.lock").read_text())["pin"]["commit"]
    home, = (s for s in formula["site"] if s["account"] == "home")
    require(home["source"] == "home", "unexpected network Home path")
    modules = {"psibase": pin, "home": home["pin"]}
    for a in apps + formula["native"]:
        name, src = a["account"], a["source"]
        require(re.fullmatch("[a-z][a-z0-9-]*", name) and re.fullmatch("apps/[a-z0-9-]+", src),
                "invalid account or source in Playground profile")
        modules[src] = a["pin"]
    # The catalog's apps are not built here, but the tester's packages are
    # read from every app's suite (tools/tester.py): each is checked out at
    # its pin too, so every checkout makes the tester that tester.lock names.
    for a in formula["catalog"]["account"]:
        require(re.fullmatch("apps/[a-z0-9-]+", a["source"]), "invalid source in the catalog")
        modules[a["source"]] = a["pin"]
    for path, commit in modules.items():
        require(git("ls-tree", "HEAD", path) == f"160000 commit {commit}\t{path}",
                f"{path} gitlink does not match its declared pin")
    missing = [path for path in modules if not (Path(path)/".git").exists()]
    if prepare and missing:
        run("git", "submodule", "update", "--init", "--depth", "1", "--jobs", "4", "--", *missing)
    for path, commit in modules.items():
        require((Path(path)/".git").exists() and git("-C", path, "rev-parse", "HEAD") == commit
                and not git("-C", path, "status", "--porcelain"), f"{path} is not clean at {commit}")
    runpy.run_path(str(ROOT/"tools/check-versions.py"))["check"]()
    # git ls-files stops at a gitlink. Audit the dock in its own checkout
    # so moving the files cannot silently drop the network Home checks.
    for folder, known in ((".", "direct-graphql-known.txt"), ("home", "home-direct-graphql-known.txt")):
        result = run(sys.executable, "-I", "psibase/tools/check-direct-graphql.py", folder,
                     "--pages", ".", "--built", "site", "--known", "tools/" + known,
                     check=False, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        require(result.returncode == 0, f"direct GraphQL use differs from tools/{known}:\n" + result.stdout)
    if prepare:
        prepare_providers(apps, links)
    # The SDK app service graph is checked on verified mounts before
    # compilation. The receipt also pins the checker and the exact inputs.
    runpy.run_path(str(ROOT/"tools/check-rust-services.py"))["check"](["fuel"])
    return apps, pin


def store_previews(folder):
    # Match the pinned App Store's shot_name, MAX_SHOTS and MAX_SHOT.
    # It stops at the first missing number and serves only one file per slot.
    shots = sorted(folder.glob("screenshot-*"))
    for n, file in enumerate(shots, 1):
        require(n <= 6 and re.fullmatch(rf"screenshot-{n}\.(png|webp|jpg)", file.name),
                f"expected one screenshot per slot, numbered 1 to 6 without gaps at {file}")
        require(file.is_file() and 0 < file.stat().st_size <= 256 * 1024,
                f"Store previews must be nonempty and at most 256 KiB at {file}")
    return shots


def teams_schema():
    # TeamsWire v3 has a little-endian version and an app name in the PSSZ header.
    # A legacy package can have exactly the same public Store title.
    schema = (ROOT/"apps/teams/site/message-schema").read_bytes()
    require(len(schema) >= 25 and int.from_bytes(schema[8:12], "little") == 3
            and schema[20:25] == b"teams", "expected TeamsWire v3 for @teams")
    return schema


def check_files(app):
    name = app["account"]
    folder = OUT/"accounts"/name
    lines = folder.with_suffix(".from").read_text().splitlines()
    for field in ("account", "source", "pin"):
        require(field + " " + app[field] in lines, f"stale {field} for {name}")
    expected = {line[73:]: line[7:71] for line in lines if line.startswith("sha256 ")}
    actual = {}
    for f in folder.rglob("*"):
        require(not f.is_symlink(), f"unexpected symlink in {folder}")
        if f.is_file():
            actual[str(f.relative_to(folder))] = digest(f.read_bytes())
    require(actual and actual == expected, f"file inventory changed for {name}")
    require(read(folder/"psibase.json")["account"] == name, f"wrong account for {name}")
    if name == "teams":
        require((folder/"site/message-schema").read_bytes() == teams_schema(),
                "compiled TeamsWire does not match the pinned Teams source")
    if app.get("lists") == "yes":
        store_previews(folder/"appstore/img")
    return len(actual)


def artifacts(name):
    return [OUT/"accounts"/(name+".from"), PACKAGES/(name+".psi"), PACKAGES/(name+".json")]


def reusable(app, last):
    name = app["account"]
    if not last or last.get("formula") != app:
        return False
    if not all(p.is_file() and not p.is_symlink() and digest(p.read_bytes()) == last[p.name]
               for p in artifacts(name)):
        return False
    # Fail closed on modified output. --rebuild puts it aside for inspection.
    check_files(app)
    return True


def build_apps(apps, jobs, rebuild):
    previous = read(BUILD) if BUILD.exists() and not rebuild else {}
    # Only the packager consumes compiler output. When it alone changes,
    # validate the previous inventory, repack, then rerun the full suite.
    before = previous.get("recipe", {})
    current = recipe()
    repack = before != current and before.keys() == current.keys() and all(
        before[k] == v for k, v in current.items() if k != "tools/app_package.py")
    old = previous.get("apps", {}) if (repack or before == current) and SDK.is_file() else {}
    pending = []
    for app in apps:
        cached = reusable(app, old.get(app["account"]))
        if not cached or repack:
            pending.append((app, cached))
    repacks = sum(cached for _, cached in pending)
    print(f"App builds: {len(pending)-repacks} required, {repacks} repacks, "
          f"{len(apps)-len(pending)} verified cache hits", flush=True)

    def build_one(job):
        app, cached = job
        name = app["account"]
        if not cached:
            run("sh", "tools/accounts.sh", name)
            check_files(app)
        rows = pack(app, OUT/"accounts"/name, PACKAGES/(name+".psi"))
        print(f"@{name} Files payload: {sum(r['size'] for r in rows)} -> "
              f"{sum(r['storedSize'] for r in rows)} bytes", flush=True)

    if not SDK.is_file() and pending:
        # Only one process may install the compiler from the checked packs.
        build_one(pending.pop(0))
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        list(pool.map(build_one, pending))


def resolved_source(app):
    # check_files pins the entire emitted source tree to the build receipt.
    source = OUT/"accounts"/app["account"]/"source"
    original = ROOT/app["source"]
    deps["check_platform_output"](original, source, ROOT/"platform.lock", deps["sdk_locks"](SDK))
    deps["check_tester_output"](original, source, ROOT/"tester.lock")
    for file in [original/"app.toml", original/"tests/suite.json", *deps["locks"](original)]:
        copy = source/file.relative_to(original)
        require(copy.is_file() and copy.read_bytes() == file.read_bytes(), f"stale source for {file}")
        if file.name == "dependencies.lock":
            for mount in deps["packages"](copy.parent):
                require(not (copy.parent/mount).exists(), f"embedded {mount} for {file}")
    return source


def suite(app):
    name = app["account"]
    source = resolved_source(app)
    require((source/"tests/suite.json").is_file(), f"missing suite for {name}")
    data = json.loads(run(SDK, "test", source, "--all", "--json", stdout=subprocess.PIPE).stdout)
    require(data["total"] and data["passed"] == data["total"]
            and not data["failed"] and not data["skipped"], f"incomplete suite for {name}")
    print(f"@{name}: {data['passed']} tests passed", flush=True)
    return name, data["passed"]


def network_packages(pin, build):
    """Use the same local packages and provenance checks as psinet's set folder."""
    packages = runpy.run_path(str(ROOT/"tools/set-folder.py"))
    base = OUT/"cache"/pin/"share/psibase/packages"
    _, _, index = packages["read_index"](base)
    result = {}
    # If building both from source, accounts.sh also prepares cargo-psibase for Home.
    native = packages["formula_packages"]("native")
    invite = runpy.run_path(str(ROOT/"tools/invite.py"))
    require(native == [(n, "invite", "apps/invite") for n in invite["PACKAGES"]], "review native Invite packages")
    plan = [("account", "Fuel"), ("site", "Home"), ("page", "Www")]
    for kind, name in plan:
        options = [p for p in packages["formula_packages"](kind) if p[0] == name]
        require(len(options) == 1, f"expected one {name} package in formula.toml")
        _, account, source = options[0]
        path = OUT/"packages"/(name+".psi")
        note = path.with_suffix(".from")
        require(not note.is_symlink() and not path.is_symlink(), f"unexpected link for {name}")
        lines = note.read_text().splitlines() if note.is_file() else []
        tree = git("rev-parse", "HEAD:"+source)
        stale_page = kind == "page" and "inputs " + runpy.run_path(str(ROOT/"tools/landing.py"))["inputs"]() not in lines
        # The dock's page is prepared against the schema of psinet's own billing plugin (tools/site-package.sh).
        stale_page = stale_page or (name == "Home" and
                                    "billing-schema " + git("rev-parse", "HEAD:fuel/client-plugin/schema.bin") not in lines)
        if build and (stale_page or not path.is_file() or "tree "+tree not in lines or "against "+pin not in lines):
            run("sh", "tools/prepare-pages.sh")
            if kind == "account":
                run("sh", "tools/accounts.sh", account)
                run("sh", "tools/package.sh", account)
            elif kind == "page":
                run(sys.executable, "-I", "tools/landing.py")
            else:
                run("sh", "tools/site-package.sh", account)
        _, checksum, meta, tree = packages["own_package"](name, account, source, index, kind == "site")
        lines = note.read_text().splitlines()
        require(all(k+" "+v in lines for k, v in (("against", pin), ("account", account),
                    ("source", source), ("package", name))), f"wrong package provenance for {name}")
        if kind == "site":
            original = base/index[name]["file"]
            require(packages["meta_text"](original)[0] == meta and any(
                line.startswith(f"in-place-of the base's {name}.psi, sha256 {index[name]['sha256']} ")
                for line in lines), f"{name} does not match the base package")
        elif kind == "account":
            run(sys.executable, "-I", "tools/test-fuel-package.py", path, stdout=subprocess.PIPE)
        result[name] = {"sha256": checksum, "tree": tree}
    # Bind the service, query and page to one Git revision.
    expected = {"tree " + git("rev-parse", "HEAD:apps/invite"), "against " + pin, "inputs " + invite["inputs"]()}
    stale = False
    for name, _, _ in native:
        path = OUT/"packages"/(name+".psi")
        note = path.with_suffix(".from")
        require(not path.is_symlink() and not note.is_symlink(), f"unexpected link for {name}")
        if not path.is_file() or not note.is_file() or not expected.issubset(note.read_text().splitlines()):
            stale = True
    stale = stale or invite["probe_kept"]() is None
    if build and stale:
        run("sh", "tools/prepare-pages.sh")
        run(sys.executable, "-I", "tools/invite.py")
    for name, account, source in native:
        _, checksum, _, tree = packages["own_package"](name, account, source, index)
        result[name] = {"sha256": checksum, "tree": tree}
    invite["verify"](OUT/"packages")
    require(invite["probe_kept"]() is not None, "Invite's campaign check is not the one its package was built with")
    return result


def put_schema(target, account, schema, names=None):
    require(schema["service"] in (names or (account,)), f"wrong schema for {account}")
    path = target/(account+".json")
    require(not path.exists() or read(path) == schema, f"conflicting schemas for {account}")
    path.write_text(json.dumps(schema))


def collect_schemas(target, package, selected):
    for path in package.namelist():
        match = re.fullmatch(r"service/([a-z0-9-]+)(?:/([1-9][0-9]{0,2}))?\.json", path)
        if not match:
            continue
        account, suffix = match.groups()
        service = account+("+"+suffix if suffix else "")
        if service in selected:
            require(not suffix or int(suffix) <= 255, f"wrong suffix in {path}")
            schema = json.loads(package.read(path)).get("schema")
            require(schema, f"missing schema in {path}")
            # A package may install psibase's shared nop module under an
            # account of its own (Events does, as events+3): that schema
            # names nop.
            put_schema(target, service, schema, (service, "nop"))


def validate(apps, pin, packages, assembled=False):
    # Resolve first, then collect schemas for the declared dependency set.
    # No SDK snapshot or consumer-supplied contract may stand in for the target.
    receipts = {}
    sources = {}
    selected = set()
    for app in apps:
        name = app["account"]
        receipts[name] = {"commit": app["pin"], "files": check_files(app), "formula": app}
        receipts[name].update({p.name: digest(p.read_bytes()) for p in artifacts(name)})
        sources[name] = source = resolved_source(app)
        for project in (source, source/"providers"):
            lock = project/"dependencies.lock"
            if lock.is_file():
                selected.update(read(lock).get("interfaces", {}))
    base = (OUT/"set" if assembled else OUT/"cache"/pin)/"share/psibase/packages"
    with tempfile.TemporaryDirectory(dir=OUT, prefix="playground-") as work:
        target = Path(work)
        entries = {r["name"]: r for r in read(base/"index.json")}
        pending = ["ProdDefault"]
        if not assembled:
            formula = tomllib.loads(Path("formula.toml").read_text())
            pending += [b["package"] for b in formula["base"]]
            # Check the same provider closure during preparation and after assembly.
            for row in formula["native"]:
                for name in row["packages"]:
                    path = OUT/"packages"/(name+".psi")
                    with zipfile.ZipFile(path) as archive:
                        entries[name] = dict(json.loads(archive.read("meta.json")), file=str(path.resolve()))
                    pending.append(name)
        seen = set()
        while pending:
            package_name = pending.pop()
            if package_name in seen:
                continue
            seen.add(package_name)
            entry = entries[package_name]
            pending.extend(d["name"] for d in entry["depends"])
            with zipfile.ZipFile(base/entry["file"]) as package:
                collect_schemas(target, package, selected)
        if not assembled:
            # Before assembly, check the archives that will be added to
            # ProdDefault. Afterwards its actual dependency closure is final.
            additions = [PACKAGES/(app["account"]+".psi") for app in apps]
            if "Fuel" in packages:
                additions.append(OUT/"packages/Fuel.psi")
            for archive in additions:
                with zipfile.ZipFile(archive) as package:
                    collect_schemas(target, package, selected)
        missing = selected - {p.stem for p in target.glob("*.json")}
        require(not missing, f"missing deployed schemas: {sorted(missing)}")
        for app in apps:
            name = app["account"]
            source = sources[name]
            result = receipts[name]
            # The main lock covers SDK imports. Optional additional locks
            # pin methods introduced by companion apps or a newer platform.
            for project in (source, source/"providers"):
                if not (project/"dependencies.lock").is_file():
                    continue
                report = run(SDK, "deps", "check", project, "--source", target,
                             "--report", "json", stdout=subprocess.PIPE, check=False)
                if report.returncode:
                    sys.stderr.buffer.write(report.stdout)
                    raise SystemExit(f"dependency mismatch for {project}")
                data = json.loads(report.stdout)
                rows = {r["account"]: r["status"] for r in data["rows"]}
                expected = set(read(project/"dependencies.lock").get("interfaces", {}))
                require(data["ok"] and expected <= rows.keys(), f"dependency mismatch for {project}")
                result[str(Path(app["source"])/project.relative_to(source))] = rows
    return receipts


class LocalHTTP(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(30)
        self.sock.connect(str(SOCKET))


def request(account, path, body=None, content="application/graphql", method=None, *, encoded=False):
    conn = LocalHTTP(account+"."+HOST)
    try:
        headers = {"Accept-Encoding": "br"}
        if body is not None:
            headers["Content-Type"] = content
        conn.request(method or ("POST" if body is not None else "GET"), path, body, headers)
        reply = conn.getresponse()
        data = reply.read()
        require(reply.status == 200, f"{account}{path} returned {reply.status}")
        if encoded:
            require(reply.getheader("Content-Encoding") == "br", f"{account}{path} lost its encoding")
        elif reply.getheader("Content-Encoding") == "br":
            data = run("brotli", "-dc", input=data, stdout=subprocess.PIPE).stdout
        return data
    finally:
        conn.close()


def query(account, expression):
    """A query as text, for what no service answers compiled at the pin.

    Setcode, Exchange and Relay serve no /pql-schema, and the schema Files
    serves lacks `folder`. Each use goes to `compiled` when its service
    publishes the field.
    """
    response = json.loads(request(account, "/graphql", expression.encode()))
    require("data" in response and not response.get("errors"), f"query failed on {account}: {response}")
    return response["data"]


class Compiler:
    """The run's one tools/pql-query.ts process, bundled from the pin's sources."""
    process = None
    work = None


def compiled(account, expression):
    """A query compiled against the schema its service serves and sent to /pql.

    The answer reads as a text query's did, so a caller is the same for both.
    Nothing is sent to /graphql.
    """
    if Compiler.process is None:
        pin = runpy.run_path(str(ROOT/"tools/set-folder.py"))["pinned_commit"]()
        source = OUT/"src"/pin
        tools = list((OUT/"pages"/pin/".yarn/unplugged").glob("@esbuild-*/node_modules/@esbuild/*/bin/esbuild"))
        require(len(tools) == 1 and (source/"external/psio/js/src/index.ts").is_file(),
                "prepare the pinned page tools and PSIO before a compiled query")
        Compiler.work = tempfile.TemporaryDirectory(dir=OUT, prefix="pql-")
        tool = Path(Compiler.work.name)/"pql-query.mjs"
        run(tools[0], ROOT/"tools/pql-query.ts", "--bundle", "--platform=node", "--format=esm",
            "--log-level=warning", f"--alias:PSIO={source}/external/psio/js/src", f"--alias:BASE={source}",
            f"--outfile={tool}")
        Compiler.process = subprocess.Popen(["node", tool, SOCKET, HOST], text=True,
                                            stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    asked = Compiler.process
    asked.stdin.write(json.dumps({"account": account, "query": expression}) + "\n")
    asked.stdin.flush()
    line = asked.stdout.readline()
    require(line, f"the compiled-query tool ended while asking {account}")
    response = json.loads(line)
    require("data" in response and not response.get("errors"), f"query failed on {account}: {response}")
    return response["data"]


def binary(pin):
    return OUT / "cache" / pin / "rust/release/psibase"


def published_folder(name, entry="psibase.json"):
    """A path of someone's files and the folder the account serves can differ."""
    conn = LocalHTTP(name+"."+HOST)
    try:
        conn.request("GET", "/"+entry, headers={"Accept-Encoding": "br"})
        reply = conn.getresponse()
        reply.read()
        cid = reply.getheader("Psibase-Site-Version")
        require(reply.status == 200 and cid, f"{name}: missing published folder id")
        return cid
    finally:
        conn.close()


def verify_files(name, package, psibase, entry_point="psibase.json"):
    """Match each physical site member of a prepared .psi to the published Files tree."""
    prefix = f"site/{name}/"
    expected = {}
    folders = {}
    with zipfile.ZipFile(package) as archive, tempfile.TemporaryDirectory(dir=OUT, prefix="files-") as tmp:
        files = []
        for entry in archive.infolist():
            if not entry.filename.startswith(prefix) or entry.is_dir():
                continue
            physical = entry.filename[len(prefix):]
            logical = physical.removesuffix(".br")
            parts = logical.split("/")
            require(not set(parts).intersection({"", ".", ".."}) and logical not in expected,
                    f"{name}: invalid or duplicate file {logical}")
            for i, part in enumerate(parts):
                folders.setdefault("/".join(parts[:i]), set()).add(part)
            expected[logical] = {"size": entry.file_size, "encoding": "br" if logical != physical else ""}
            # Keep the stored bytes, including Brotli wrapping. Never extract an archive path.
            path = Path(tmp) / str(len(files))
            path.write_bytes(archive.read(entry))
            files.append(path)
        require(entry_point in expected, f"{name}: no packaged {entry_point}")
        # The stock CLI computes the correct UnixFS id for both single and multi-chunk files.
        names = list(expected)
        for start in range(0, len(files), 256):
            batch = files[start:start+256]
            lines = run(psibase, "files", "id", *batch, stdout=subprocess.PIPE, text=True).stdout.splitlines()
            require(len(lines) == len(batch), f"{name}: incomplete file IDs")
            for path, line in zip(batch, lines):
                cid, _, printed = line.partition("  ")
                require(printed == str(path) and cid, f"{name}: invalid file ID result")
                expected[names[int(path.name)]]["handle"] = cid

    def walk(path, cid):
        remaining = folders.get(path, set()).copy()
        cursor = ""
        while True:
            here = json.dumps("/site/" + path if path else "/site")
            query = ('{folder(account:' + json.dumps(name) + ',path:' + here +
                     ',first:100,after:' + json.dumps(cursor) + ')'
                     '{id count entries{name kind size handle encoding} hasNextPage endCursor}}')
            response = json.loads(request("ipfs", "/graphql", query.encode()))
            page = (response.get("data") or {}).get("folder") if not response.get("errors") else None
            require(page and page["id"] == cid and page["count"] == len(folders[path]),
                    f"{name}: wrong or missing Files folder {path!r}")
            for row in page["entries"]:
                child = row["name"]
                full = path + "/" + child if path else child
                require(child in remaining, f"{name}: extra or repeated entry {full}")
                remaining.remove(child)
                if row["kind"] == "folder":
                    require(full in folders and full not in expected, f"{name}: unexpected folder {full}")
                    walk(full, row["handle"])
                else:
                    actual = {k: row[k] for k in ("size", "encoding", "handle")}
                    require(row["kind"] == "file" and actual == expected.get(full),
                            f"{name}: file mismatch {full} {actual} vs {expected.get(full)}")
            if not page["hasNextPage"]:
                require(not remaining, f"{name}: missing {path}: {sorted(remaining)}")
                return
            require(page["entries"] and page["endCursor"] == page["entries"][-1]["name"],
                    f"{name}: bad cursor at {path}")
            cursor = page["endCursor"]

    root = published_folder(name, entry_point)
    walk("", root)
    require(root == published_folder(name, entry_point), f"{name}: publication changed during verification")
    return {"root": root, "files": expected}


def verify(apps, report, pin):
    network = json.loads(request("home", "/common/chainid")).lower()
    require(re.fullmatch("[a-f0-9]{64}", network) and int(network, 16), "invalid chain ID")
    authority = Path(os.environ.get("PSIBASE_CA", str(Path.home()/".psibase-dev-ca")))
    public = run("curl", "-q", "-fsS", "--max-time", "10", "--noproxy", "*",
                 "--cacert", authority/"ca.pem", "--resolve", f"home.{HOST}:{PORT}:127.0.0.1",
                 f"https://home.{HOST}:{PORT}/common/chainid", stdout=subprocess.PIPE)
    require(json.loads(public.stdout).lower() == network, "HTTPS and local socket refer to different chains")
    require(json.loads(request("x-signup", "/status"))["open"], "local signup closed")
    for app in apps:
        name = app["account"]
        folder = OUT/"accounts"/name
        deployed = {}
        tree = verify_files(name, PACKAGES/(name+".psi"), binary(pin))
        remote = tree["root"]
        physical = tree["files"]
        require(len(physical) == report[name]["files"], f"incomplete site for {name}")
        report[name]["stored"] = sum(f["size"] for f in physical.values())
        report[name]["compressed"] = sum(f["encoding"] == "br" for f in physical.values())
        report[name]["site"] = remote
        if app.get("lists") == "yes":
            listing = compiled("appstore", f'{{app(account:"{name}"){{card{{version}}}}}}')["app"]
            require(listing and listing["card"]["version"] == remote, f"stale listing for {name}")
        code = {}
        for path, suffix in read(folder/"psibase.json").get("code", {}).items():
            service = name + suffix
            expected = run(binary(pin), "code-hash", "--raw", folder/path, stdout=subprocess.PIPE).stdout
            actual = query("setcode", f'{{code(account:"{service}"){{codeHash}}}}')["code"]
            require(actual and actual["codeHash"].lower() == expected.hex(),
                    f"unexpected stored code for {service}")
            code[service] = expected.hex()
        report[name]["code"] = code
        for prefix in ["site", "client", "server", "cli"]:
            for f in sorted((folder/prefix).rglob("*")):
                if not f.is_file() or (prefix == "site" and f.name.startswith("_")):
                    continue
                path = "/" + str(f.relative_to(folder/"site" if prefix == "site" else folder))
                # An SDK-supplied Brotli stream is itself a release artifact.
                # Compare its exact bytes at the browser's decoded route.
                encoded = path.endswith(".br")
                path = path.removesuffix(".br")
                data = request(name, path, encoded=encoded)
                require(data == f.read_bytes(), f"served bytes differ for {name}{path}")
                deployed[path] = digest(data)
        require(request(name, "/psibase.json") == (folder/"psibase.json").read_bytes(),
                f"wrong live manifest for {name}")
        require(request("home", "/@"+name+"/"), f"Home failed for {name}")
        report[name]["served"] = deployed
        print(f"@{name}: {len(physical)} stored files and {len(deployed)} served files matched", flush=True)
    for name in ("contacts", "chat", "oply"):
        require(request(name, "/pql-schema"), f"empty query schema for {name}")
    # Exercise both query and index access via the Exchange hostname.
    # An empty market list is expected on a fresh chain.
    book = query("ex", "{public{config{gridBits maxLevels} markets(first:1){nodes{id}}"
                       " indexed(market:1){handed done}}}")["public"]
    require(book["config"]["gridBits"] > 0 and book["config"]["maxLevels"] > 0 and
            isinstance(book["markets"]["nodes"], list) and
            0 <= book["indexed"]["done"] <= book["indexed"]["handed"],
            "unexpected Exchange configuration or index counts")
    check_relays(pin)
    game = compiled("oply", '{inspect(session:""){network sandbox}}')["inspect"]
    require(game["network"].lower() == network and game["sandbox"] is False,
            "Coinopoly did not bind to the running chain")
    return network


def check_relays(pin):
    """Check current pages and services without choosing a checkpoint or peering."""
    # The header relays only serve prepared PQL. The catalog browser test
    # executes each app's own binary status request and checks the response.
    for name in ("btcrelay", "ethrelay"):
        require(request(name, "/pql-schema"), f"no PQL schema for @{name}")
    package = OUT/"set/share/psibase/packages/Relay.psi"
    with zipfile.ZipFile(package) as z, tempfile.TemporaryDirectory(dir=OUT) as tmp:
        for service in json.loads(z.read("meta.json"))["services"]:
            wasm = z.read("service/" + service.replace("+", "/") + ".wasm")
            module = Path(tmp)/"service.wasm"
            module.write_bytes(wasm)
            expected = run(binary(pin), "code-hash", "--raw", module, stdout=subprocess.PIPE).stdout
            code = query("setcode", f'{{code(account:"{service}"){{codeHash}}}}')["code"]
            require(code and code["codeHash"].lower() == expected.hex(), f"wrong code for {service}")
    verify_files("relay", package, binary(pin), "index.html")
    require(query("relay", "{networks(first:1){rows{channel}}}")["networks"] is not None,
            "no Psibase relay response")
    print("Relays: checked Bitcoin and Ethereum schemas, Psibase networks and verifier")


def check_catalog(apps):
    """Verify the public card, served icon and platform helpers, not just the package."""
    expected = {a["account"]: (OUT/"accounts"/a["account"]/"appstore/img/icon.svg")
                for a in apps if a.get("lists") == "yes"}
    expected["fuel"] = ROOT/"fuel/listing/appstore/img/icon.svg"
    for row in tomllib.loads(Path("formula.toml").read_text())["native"]:
        if row.get("lists") == "yes":
            expected[row["account"]] = ROOT/row["source"]/"listing/appstore/img/icon.svg"
    expected["tokens"] = ROOT/"psibase/packages/user/Tokens/listing/appstore/img/icon.svg"
    store = compiled("appstore", "{apps(first:100){edges{node{account name icon}} hasNextPage} featured{account}}")
    require(not store["apps"]["hasNextPage"], "extend the Store check for pagination")
    cards = {e["node"]["account"]: e["node"] for e in store["apps"]["edges"]}
    require([c["account"] for c in store["featured"]] ==
            tomllib.loads(Path("formula.toml").read_text())["store"]["featured"], "wrong featured apps")
    # Tokens is the base's package: the Store shows the base's own name for it.
    for account, title in (("ex", "Exchange"), ("fuel", "Fuel"), ("tokens", "Wallet"), ("invite", "Invite"),
                           ("activity", "Activity"),
                           ("git", "Git"), ("github", "GitHub"), ("teams", "Teams")):
        require(cards.get(account, {}).get("name") == title, f"unexpected Store name for {account}")
    require(request("teams", "/message-schema") == teams_schema(),
            "served TeamsWire does not match the pinned Teams source")
    icons = {}
    screenshots = 0
    for account, path in expected.items():
        require(cards.get(account, {}).get("icon"), f"missing Store icon for {account}")
        icon = request("appstore", f"/listing/{account}/icon")
        require(icon == path.read_bytes(), f"Store returned the wrong icon for {account}")
        icons[account] = digest(icon)
        for n, file in enumerate(store_previews(path.parent), 1):
            route = f"/listing/{account}/shot/{n}"
            require(request("appstore", route) == file.read_bytes(), f"wrong Store screenshot at {route}")
            screenshots += 1
    print(f"Store: {len(cards)} listings, {len(icons)} icons and {screenshots} screenshots matched")
    return icons


def check_branding(pin):
    """Compare the network profile, both Files chunks and the direct logo with Home."""
    build = runpy.run_path(str(ROOT/"tools/set-folder.py"))
    name, logo, document = build["network_brand"](OUT/"packages/Home.psi")
    with tempfile.TemporaryDirectory(dir=OUT, prefix="brand-") as tmp:
        image, profile = str(Path(tmp)/"logo.png"), str(Path(tmp)/"profile.pjson")
        Path(image).write_bytes(logo)
        Path(profile).write_bytes(document)
        ids = build["handles"](str(binary(pin)), [image, profile])
    actual = compiled("branding", "{networkName networkProfile logo}")
    require(actual == {"networkName": name, "networkProfile": ids[profile], "logo": "/network_logo"},
            "unexpected network name, profile or logo")
    require(request("ipfs", "/ipfs/" + ids[profile]) == document, "wrong branding document")
    require(request("ipfs", "/ipfs/" + ids[image]) == logo and
            request("branding", actual["logo"]) == logo, "wrong network logo")
    print(f"@branding: {name}, profile {ids[profile]} and both logo paths matched")
    return {**actual, "icon": ids[image]}


def check_psi_icon(token, logo_id):
    # The record and the path the Tokens view actually loads must agree.
    token = int(token)
    require(0 < token < 2**32, "invalid billing token")
    info = compiled("tokens", "{token(tokenId:%d){issuer name icon}}" % token)["token"]
    require(info == {"issuer": "psi", "name": "psi", "icon": logo_id},
            "PSI does not use the published Psinet logo")
    require(request("tokens", "/proxy/ipfs/ipfs/" + logo_id) == request("branding", "/network_logo"),
            "the Tokens image differs from the network logo")
    return info


def store_choices():
    return compiled("appstore", "{preAdded}")


def verify_front_page():
    from urllib.parse import urlsplit
    conn = LocalHTTP(HOST)
    try:
        conn.request("GET", "/")
        response = conn.getresponse()
        response.read()
        target = urlsplit(response.getheader("Location", ""))
        require(response.status == 307 and target.hostname == "www."+HOST and target.path in ("", "/"),
                "the network root does not redirect to www")
    finally:
        conn.close()


def check_code(pin, account, module):
    """Compare deployed code with the uncompressed service module in the package."""
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        path = Path(tmp)/"service.wasm"
        path.write_bytes(module)
        expected = run(binary(pin), "code-hash", "--raw", path, stdout=subprocess.PIPE).stdout.hex()
    code = query("setcode", '{code(account:' + json.dumps(account) + '){codeHash}}')["code"]
    require(code and code["codeHash"].lower() == expected, f"wrong code on {account}")
    return expected


def check_campaign():
    """Invite's own check of the campaign the host issues for: its seats, the
    host's public point and what a new account is given, as Invite's script
    of the pin names them. Returns the check's line."""
    invite = runpy.run_path(str(ROOT/"tools/invite.py"))
    probe = invite["probe_kept"]()
    require(probe is not None, "Invite's campaign check is missing; run build")
    said = run(sys.executable, "-I", ROOT/invite["SOURCE"]/"tools/campaign.py", "--settings",
               stdout=subprocess.PIPE).stdout
    settings = json.loads(said)
    issuer = json.loads(request("x-signup", "/issuer"))
    require(issuer.get("ready") and issuer.get("invite_service") == "invite" and
            issuer.get("campaign") == settings["child"] and re.fullmatch("04[0-9a-fA-F]{128}", issuer.get("key") or ""),
            "the sign-up service is not ready to issue for Invite's campaign: " + str(issuer.get("why", ""))[:200])
    checked = run("node", probe, SOCKET, HOST, settings["child"], issuer["key"],
                  str(settings["gift"]), str(settings["starter"]), stdout=subprocess.PIPE, text=True).stdout
    return checked.strip().splitlines()[-1]


def check_network(pin, packages):
    """Read back the real boot choices. Never change an existing chain during verify."""
    service = compiled("transact", "{billingService}")["billingService"]
    require(service == "fuel", "Transact must name @fuel")
    config = compiled("fuel", "{getBillingConfig{enabled token feeReceiver}}")["getBillingConfig"]
    proof_pages = compiled("fuel", "{proofPages}")["proofPages"]
    require(proof_pages == 32, f"proof memory is {proof_pages} pages, expected 32")
    print(f"Proof memory: {proof_pages} pages")
    require(config and config["enabled"] and config["feeReceiver"] == "psi" and
            str(config["token"]) == (SOCKET.parent/"psi-token").read_text().strip(),
            "Fuel is not billing in the test token")
    signup = json.loads(request("x-signup", "/status"))
    require(signup["open"] and signup.get("invite_service") == "invite", "sign-up is not open through @invite")
    campaign = check_campaign()
    store = store_choices()
    require("fuel" in store["preAdded"], "wrong Fuel defaults")
    card = compiled("appstore", '{app(account:"fuel"){card{version}}}')["app"]
    folder = query("ipfs", '{folder(account:"fuel",path:"/site/listing"){id}}')["folder"]
    require(card and folder and card["card"]["version"] == folder["id"], "wrong Fuel listing")
    for name, record in packages.items():
        account = name.lower()
        path = OUT/"packages"/(name+".psi")
        require(digest(path.read_bytes()) == record["sha256"], f"{name} package changed")
        if name == "PsinetInvite":
            account = "invite"
            with zipfile.ZipFile(path) as archive:
                record["code"] = {service: check_code(pin, service,
                                  archive.read("service/" + service.replace("+", "/") + ".wasm"))
                                  for service in ("invite", "invite+1")}
            tree = verify_files(account, path, binary(pin))
            record.update(site=tree["root"], files=len(tree["files"]))
            # The HTTP query serves the site/ subdirectory. The plugin lives
            # at /client in Files and is covered by verify_files.
            with zipfile.ZipFile(path) as archive:
                for asset in ("index.html","join.html","sponsor.js","guest.js","membership/contract.md"):
                    physical = "site/invite/site/" + asset
                    if physical+".br" in archive.namelist():
                        expected = run("brotli","-dc",input=archive.read(physical+".br"),stdout=subprocess.PIPE).stdout
                    else:
                        expected = archive.read(physical)
                    require(request(account, "/"+asset)==expected, "wrong Invite asset "+asset)
            continue
        tree = verify_files(account, path, binary(pin), "index.html")
        record.update(site=tree["root"], files=len(tree["files"]))
        with zipfile.ZipFile(path) as archive:
            module = "client/client-plugin.wasm"
            if name == "Www":
                verify_front_page()
                module = "signing.html"
            assets = ["index.html", module]
            for asset in assets:
                site_file = f"site/{account}/{asset}"
                data = request(account, "/"+asset)
                if tree["files"][asset]["encoding"] == "br":
                    stored = archive.read(site_file+".br")
                    expected = run("brotli", "-dc", input=stored, stdout=subprocess.PIPE).stdout
                else:
                    expected = archive.read(site_file)
                require(data == expected, f"wrong {account}/{asset}")
            if name == "Fuel":
                record["code"] = check_code(pin, "fuel", archive.read("service/fuel.wasm"))
        print(f"@{account}: {record['files']} stored files, entry points matched", flush=True)
    print(f"Transact bills through @fuel in token {config['token']}, sign-up is open through @invite: {campaign}")
    return {"service": service, **config, "signupCampaign": campaign, "proofPages": proof_pages}


def install_introducer(pin):
    # A Playground host is a disposable loopback node. Just like XSignup,
    # XIntro runs on this host only. It never goes into a consensus transaction.
    packages = OUT/"set/share/psibase/packages"
    run(binary(pin), "install", "-a", f"http://{HOST}/", "--package-source", packages,
        "--local", "-y", "XIntro", "--proxy", "unix:" + str(SOCKET))


def local_chain(pin):
    run("sh", "tools/boot.sh", "--signup")
    install_introducer(pin)
    # A playground lets a visitor in without signing in. The checks that follow
    # are a visitor's reads and need it so; where the caller asks for the node's
    # own rule (PSINET_SIGN_IN=required) it is put back after them (main).
    request("x-http", "/identity_gate", b'{"required":false}', "application/json", "PUT")


def assemble(pin, refresh):
    source = OUT/"cache"/pin/"share/psibase/packages"
    script = [sys.executable, "-I", "tools/set-folder.py"]
    if refresh and run(*script, "check", stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                       check=False).returncode:
        run(*script, source)
    run(*script, "check")
    return digest((OUT/"set/share/psibase/packages/index.json").read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["build", "start", "verify", "run"], nargs="?", default="run",
                        help="run builds, tests, boots the full set and verifies it")
    parser.add_argument("--rebuild", action="store_true", help="ignore previous app build receipts")
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=2, help="concurrent app builds")
    parser.add_argument("--platform-source", type=Path,
                        help="offline folder of platforms keyed by CID, for build or run")
    args = parser.parse_args()
    action = args.action
    cache = Path(os.environ.get("PSIDK_DEPENDENCY_CACHE", OUT/"sdk-work/dependency-cache")).absolute()
    os.environ["PSIDK_DEPENDENCY_CACHE"] = str(cache)
    source = args.platform_source or os.environ.get("PSINET_PLATFORM_SOURCE")
    source = Path(source).absolute() if source else None
    if source:
        os.environ["PSINET_PLATFORM_SOURCE"] = str(source)
    started = time.monotonic()
    os.chdir(ROOT)
    os.umask(0o077)
    require(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:localhost|lvh\.me)", HOST),
            "use a local development host: <name>.localhost or <name>.lvh.me")
    require(SIGN_IN in ("", "required"), "PSINET_SIGN_IN is 'required' or not set")
    require(PORT.isascii() and PORT.isdigit() and 1024 <= int(PORT) <= 65535, "invalid port")
    os.environ.update(PSINET_HOST=HOST, PSINET_PORT=PORT)
    for var in ("PSIDK_HOME", "PSINODE_ARGS", "BOOT_KEY", "PSIBASE_TOKEN", "PSINODE_URL"):
        os.environ.pop(var, None)
    build = action in ("build", "run")
    start = action in ("start", "run")
    require(build or not args.rebuild, "--rebuild needs build or run")
    if start:
        require(len(os.fsencode(SOCKET)) < 104, "clone in a shorter path for the Unix socket")
        require(not SOCKET.parent.exists() and not (OUT/"boot.log").exists(),
                "a chain already exists here. Use verify or a fresh checkout")
    platform = deps["read_platform"](ROOT/"platform.lock")
    if build and source:
        deps["platform_location"](platform, cache, source)
    apps, pin = inputs(build)
    if not build:
        require(BUILD.is_file(), "run the build and tests first")
        require(all(p.is_file() and not p.is_symlink() for a in apps for p in artifacts(a["account"])),
                "missing or invalid build artifact")
    if build:
        run("sh", "tools/fetch.sh")
        build_toolchain()
        prepare_platform(platform, pin, cache, source)
        run("sh", "tools/build.sh")
        check_platform_sources(platform, pin, cache)
    run("sh", "tools/check-outputs.sh")
    packages = network_packages(pin, build)
    if build:
        # After psinet's own packages: a suite may name one of them (Fuel).
        prepare_tester()
    if build:
        build_apps(apps, args.jobs, args.rebuild)
    require(SDK.is_file() and SDK_TOOL.is_file() and digest(SDK.read_bytes()) == digest(SDK_TOOL.read_bytes()),
            "SDK version mismatch")
    report = validate(apps, pin, packages)
    receipt = {"psinet": git("rev-parse", "HEAD"), "psibase": pin, "recipe": recipe(),
               "apps": report, "packages": packages, "basePackages": base_packages(pin)}
    if build:
        with ThreadPoolExecutor(max_workers=args.jobs) as pool:
            for name, count in pool.map(suite, apps):
                report[name]["passed"] = count
        inputs(False)
        BUILD.write_text(json.dumps(receipt, indent=2)+"\n")
    else:
        previous = read(BUILD)
        require(previous["recipe"] == recipe() and previous["psibase"] == pin,
                "the build inputs changed; run build")
        for name, item in report.items():
            item["passed"] = previous["apps"][name]["passed"]
        require(report == previous["apps"], "outputs differ from tested artifacts; run build")
    receipt["setIndexSha256"] = assemble(pin, build or start)
    checked = validate(apps, pin, packages, assembled=True)
    for name, item in checked.items():
        item["passed"] = report[name]["passed"]
    require(checked == report, "the prepared network differs from the checked app providers")
    if build:
        BUILD.write_text(json.dumps(receipt, indent=2)+"\n")
    if start:
        require(not any(os.environ.get(k) for k in ("PSINET_SIGNUP", "PSIBASE_TLS_KEY", "PSIBASE_TLS_CERT")),
                "use dedicated Playground settings")
        local_chain(pin)
    if start or action == "verify":
        receipt["network"] = verify(apps, report, pin)
        receipt["billing"] = check_network(pin, packages)
        receipt["branding"] = check_branding(pin)
        receipt["psi"] = check_psi_icon(receipt["billing"]["token"], receipt["branding"]["icon"])
        receipt["icons"] = check_catalog(apps)
        LIVE.write_text(json.dumps(receipt, indent=2)+"\n")
        if start and SIGN_IN == "required":
            request("x-http", "/identity_gate", b'{"required":true}', "application/json", "PUT")
            print("The sign-in rule is on, as asked: a visitor is taken to sign in. "
                  "(`verify` reads as a visitor and needs it off.)")
        print(f"Open https://home.{HOST}:{PORT}/@oply/")
    inputs(False)
    print(f"{action} completed in {time.monotonic()-started:.1f} s")


if __name__ == "__main__":
    main()
