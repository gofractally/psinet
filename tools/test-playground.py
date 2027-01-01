"""Offline package and cache regressions. Run python3 -I tools/test-playground.py."""
import hashlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, call, patch
from zipfile import ZipFile

TOOLS = Path(__file__).resolve().parent
build = runpy.run_path(str(TOOLS/"app_package.py"))["build_package"]
restore = runpy.run_path(str(TOOLS/"restore-app.py"))["restore"]
playground = runpy.run_path(str(TOOLS/"playground.py"))


class TestNetwork(unittest.TestCase):
    def test_pit_desk_identifies_the_same_chain(self):
        verify = playground["verify_pit_route"]
        chain = bytes(range(32))
        desk = bytes([54]) + chain + bytes(22)
        get = Mock(return_value=desk)
        with patch.dict(verify.__globals__, request=get):
            verify(chain.hex())
            get.assert_called_once_with("pit", "/desk/pit+1/0/0")
            for data in [b"site", desk[:-1], bytes(55), desk[:1] + bytes(32) + desk[33:]]:
                get.return_value = data
                with self.assertRaisesRegex(SystemExit, "Pit desk"):
                    verify(chain.hex())

    def test_accounts_pictures_and_child_approval_coexist(self):
        apply = runpy.run_path(str(TOOLS/"client-sites.py"))["apply"]
        login = "    async fn login(&self, _user: String, _service: String, _chain: String) -> Result<()> {"
        first = "    async fn child_question(&self, id: String) -> Result<String> {"
        src = "rust/accounts-client-plugin/src"
        diff = (f"--- a/{src}/lib.rs\n+++ b/{src}/lib.rs\n@@ -1,2 +1,3 @@\n"
                " impl ApiHandler for Accounts {\n+    async fn pictures(&self) {}\n"
                f" {login}\n").encode()
        with tempfile.TemporaryDirectory() as tmp, patch.dict(apply.__globals__, git=Mock(return_value=diff)):
            target = Path(tmp)/"lib.rs"
            before = "impl ApiHandler for Accounts {\n" + first + "\n    }\n" + login + "\n"
            target.write_text(before)
            apply(Path(tmp), ["before", "after"], src, Path(tmp))
            self.assertEqual(target.read_text(), before.replace(first, "    async fn pictures(&self) {}\n" + first))

    def test_proof_limit_readback_rejects_platform_default(self):
        check = playground["check_network"]
        for pages in (8, 31, 33):
            query = Mock(side_effect=[{"billingService": "fuel"}, {"getBillingConfig": {}},
                                      {"proofPages": pages}])
            with patch.dict(check.__globals__, query=query), self.assertRaisesRegex(
                    SystemExit, f"proof memory is {pages} pages, expected 32"):
                check("pin", {})
            query.assert_called_with("fuel", "{proofPages}")

    def test_base_listing_preserves_code_and_both_boot_paths(self):
        attach = runpy.run_path(str(TOOLS/"set-folder.py"))["attach_listing"]
        with tempfile.TemporaryDirectory() as tmp, patch.dict(attach.__globals__, TOP=tmp):
            root = Path(tmp)
            repo = root/"apps/relay"
            (repo/"appstore/img").mkdir(parents=True)
            (repo/"appstore/img/icon.svg").write_text("<svg/>")
            (repo/"appstore/listing.md").write_text("# Example")
            (repo/"profile.json").write_text(json.dumps(
                dict(name="Example", summary="Status", category="network")))
            row = dict(package="Relay", account="relay", source="apps/relay")
            package = root/"Relay.psi"
            modules = {"service/relay.wasm": b"service", "service/verify-rly.wasm": b"proof",
                       "service/verify-rly.json": b'{"flags":["isVerify"]}',
                       "site/relay/client/client-plugin.wasm": b"plugin"}
            init = {"service": "relay", "method": "init"}
            with ZipFile(package, "w") as z:
                z.writestr("meta.json", json.dumps(dict(name="Relay", accounts=["relay"], depends=[])))
                z.writestr("script/postinstall.json", json.dumps([init]))
                for name, data in modules.items():
                    z.writestr(name, data)
            attach(package, row)
            with ZipFile(package) as z:
                self.assertEqual({key: z.read(key) for key in modules}, modules)
                self.assertEqual(json.loads(z.read("meta.json"))["depends"][0]["name"], "AppStore")
                action, = json.loads(z.read("script/postboot.json"))
                self.assertEqual(json.loads(z.read("script/postinstall.json")), [init, action])
                self.assertEqual(action, dict(sender="relay", service="appstore", method="listIfReady",
                                              data=dict(folder="/site/listing", name="Example",
                                                        line="Status", category="network")))
            with self.assertRaises(SystemExit):
                attach(package, row)

    def test_store_screenshots_are_readable_as_stored(self):
        stored = runpy.run_path(str(TOOLS/"app_package.py"))["stored_file"]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = b"x" * 1024
            for ext in ("png", "webp", "jpg"):
                path = "appstore/img/screenshot-1." + ext
                for name in (path, "source/" + path):
                    file = root/name
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_bytes(raw)
                    row, data = stored(root, file)
                    if name == path:
                        self.assertEqual((row["storedPath"], data), (path, raw))
                    else:
                        self.assertEqual(row["storedPath"], name + ".br")

    def test_store_preview_constraints_before_boot(self):
        check = playground["store_previews"]
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            self.assertEqual(check(folder), [])
            for n in range(1, 7):
                (folder/f"screenshot-{n}.png").write_bytes(b"x" * (256 * 1024))
            self.assertEqual(len(check(folder)), 6)
            for invalid in ("screenshot-7.png", "screenshot-1.jpg", "screenshot-0.bmp"):
                (folder/invalid).touch()
                with self.assertRaises(SystemExit):
                    check(folder)
                (folder/invalid).unlink()
            bad = folder/"screenshot-2.png"
            bad.write_bytes(b"x" * (256 * 1024 + 1))
            with self.assertRaises(SystemExit):
                check(folder)
            bad.unlink()
            with self.assertRaises(SystemExit):
                check(folder)

    def test_platform_artwork_only_augments_missing_paths(self):
        prepare = runpy.run_path(str(TOOLS/"set-folder.py"))
        additions = prepare["SITE_ASSETS"]["MultiAuth"]
        path, = additions
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/"MultiAuth.psi"
            with ZipFile(target, "w") as z:
                z.writestr("meta.json", b"{}")
            prepare["add_site_assets"](target, additions)
            with ZipFile(target) as z:
                self.assertEqual(z.read("meta.json"), b"{}")
                data = subprocess.check_output(["brotli", "-dc"], input=z.read(path+".br"))
                self.assertEqual(data, (TOOLS.parent/additions[path]).read_bytes())
            before = target.read_bytes()
            with self.assertRaises(SystemExit), patch("sys.stderr", io.StringIO()):
                prepare["add_site_assets"](target, {path.upper(): additions[path]})
            self.assertEqual(target.read_bytes(), before)

    def test_suite_uses_locked_kit_even_if_other_sdk_is_set(self):
        sdk = playground["SDK"]
        with patch.dict("os.environ", {"PSIDK_HOME": "/other"}), patch("subprocess.run") as run:
            playground["run"](sdk, "test")
            self.assertEqual(run.call_args.kwargs["env"]["PSIDK_HOME"], str(sdk.parent))

    def test_home_starters_and_billing_match_psinet(self):
        root = TOOLS.parent
        config = json.loads((root/"home/ui/src/app-catalog.json").read_bytes())
        formula = playground["tomllib"].loads((root/"formula.toml").read_text())
        biller, = [a for a in formula["account"] if a.get("bills") == "yes"]
        profile = json.loads((root/biller["source"]/"listing/profile.json").read_bytes())
        self.assertEqual(config["names"][biller["account"]], profile["name"])
        self.assertEqual(config["start"].count("$billing"), 1)
        platform = {row.split("|")[0].strip() for row in
                    (root/"psibase/rust/psibase_client_plugin/apps.txt").read_text().splitlines()
                    if "|" in row and not row.startswith("#")}
        native = {a["account"] for a in formula["native"]}
        self.assertTrue(native.isdisjoint(platform))
        for entry in formula["native"]:
            profile = json.loads((root/entry["source"]/"listing/profile.json").read_bytes())
            self.assertEqual(config["names"][entry["account"]], profile["name"])
        available = platform | native | {a["account"] for a in formula["account"]} | {"$billing"}
        self.assertFalse(set(config["start"]) - available)
        self.assertEqual(len(set(config["start"])), len(config["start"]))

    def test_invite_comes_from_the_network_tree(self):
        kit = runpy.run_path(str(TOOLS/"set-folder.py"))
        native = kit["formula_packages"]("native")
        self.assertEqual(native, [("InviteService", "invite", "invite"), ("Invite", "invite", "invite")])
        self.assertFalse({name for name, _, _ in kit["formula_packages"]("base")} &
                         {name for name, _, _ in native})
        self.assertEqual(kit["all_needed"](["InviteService", "Tokens"],
                         {"Tokens": {"depends": []}}, {"InviteService": object()}), (["Tokens"], []))
        for name, account, source in native:
            with self.assertRaises(SystemExit), patch("sys.stderr", io.StringIO()):
                kit["own_package"](name, account, source, {name: {}})

    def test_invite_listing_matches_the_network_catalog(self):
        root = TOOLS.parent
        profile = json.loads((root/"invite/listing/profile.json").read_bytes())
        for filename in ("postinstall.json", "postboot.json"):
            actions = json.loads((root/"invite"/filename).read_bytes())
            self.assertEqual([a["data"] for a in actions if a["sender"] == "invite"
                              and a["service"] == "appstore" and a["method"] == "listIfReady"],
                             [dict(folder="/site", name=profile["name"], line=profile["summary"],
                                   category=profile["category"])])
        self.assertIn("invite", json.loads((root/"home/ui/src/app-catalog.json").read_bytes())["start"])

    def test_tokens_display_metadata_preserves_icons_and_code(self):
        rename = runpy.run_path(str(TOOLS/"set-folder.py"))["tokens_metadata"]
        compress = runpy.run_path(str(TOOLS/"app_package.py"))["compress"]
        source = TOOLS.parent/"psibase/packages/user/Tokens/listing"
        prefix = "site/tokens/listing/"
        script = dict(sender="tokens", service="appstore", method="listIfReady",
                      data=dict(name="Wallet", category="money", folder="/site/listing", line="held"))
        with tempfile.TemporaryDirectory() as tmp:
            for kind, files in (
                    ("Tokens", {prefix+n+".br": compress((source/n).read_bytes())
                                for n in ("profile.json", "appstore/listing.md")}),
                    ("AppStore", {f"script/{phase}.json": json.dumps([script]).encode()
                                  for phase in ("postinstall", "postboot")})):
                package = Path(tmp)/(kind+".psi")
                kept = {"service/code.wasm": b"code", prefix+"appstore/img/icon.svg": b"icon"}
                if kind == "Tokens":
                    kept["script/postinstall.json"] = b"init"
                with ZipFile(package, "w") as z:
                    for key, data in {**files, **kept}.items():
                        z.writestr(key, data)
                rename(package, kind)
                with ZipFile(package) as z:
                    for key, data in kept.items():
                        self.assertEqual(z.read(key), data)
                    for key in files:
                        if kind == "AppStore":
                            self.assertEqual(json.loads(z.read(key)), [
                                dict(script, data=dict(script["data"], name="Tokens"))])
                        else:
                            raw = subprocess.check_output(["brotli", "-dc"], input=z.read(key))
                            if key.endswith("json.br"):
                                self.assertEqual(json.loads(raw), dict(json.loads((source/"profile.json").read_bytes()), name="Tokens"))
                            else:
                                self.assertEqual(raw.splitlines()[0], b"# Tokens")

    def test_token_icon_uses_the_shared_raw_logo_handle(self):
        issue = runpy.run_path(str(TOOLS/"set-folder.py"))["psi_icon"]
        logo = (TOOLS.parent/"home/ui/public/psinet.png").read_bytes()
        self.assertEqual(issue(27, logo), {
            "sender": "psi", "service": "tokens", "method": "setIcon",
            "data": {"token_id": 27, "handle": "01551220"+hashlib.sha256(logo).hexdigest()},
        })
        for token in (0, False, "1", -1, 2**32):
            with self.assertRaises(SystemExit):
                issue(token, logo)

    def test_token_check_rejects_wrong_issuer_and_swapped_image(self):
        check = playground["check_psi_icon"]
        token = dict(issuer="psi", name="psi", icon="cid")
        with patch.dict(check.__globals__, query=lambda *_: {"token":token},
                        request=lambda *_: b"logo"):
            self.assertEqual(check(3,"cid"), token)
            with self.assertRaises(SystemExit):
                check(3,"another")
            with patch.dict(token, issuer="other"), self.assertRaises(SystemExit):
                check(3,"cid")
            with patch.dict(check.__globals__, request=lambda service, _: service.encode()), self.assertRaises(SystemExit):
                check(3,"cid")

    def test_front_page_is_deterministic_public_and_has_no_services(self):
        build = runpy.run_path(str(TOOLS/"landing.py"))["package"]
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)/"dist"
            site.mkdir()
            for f in ("index.html", "signing.html", "psinet.png", "robots.txt", "_csp"):
                (site/f).write_bytes((f+"\n").encode()*100)
            dest = Path(tmp)/"Www.psi"
            build(site, dest)
            original = dest.read_bytes()
            build(site, dest)
            self.assertEqual(original, dest.read_bytes())
            with ZipFile(dest) as z:
                meta = json.loads(z.read("meta.json"))
                self.assertEqual(meta["accounts"], ["www"])
                self.assertEqual(meta["services"], [])
                self.assertEqual(json.loads(z.read("script/postinstall.json")),
                                 [dict(sender="www", service="http", method="setPublic", data={"isPublic": True})])
                self.assertEqual(z.read("site/www/_csp"), (site/"_csp").read_bytes())
                self.assertEqual(z.read("site/www/robots.txt"), (site/"robots.txt").read_bytes())
                self.assertIn("site/www/index.html.br", z.namelist())
            (site/"_csp").unlink()
            with self.assertRaisesRegex(SystemExit, "_csp"):
                build(site, dest)

    def test_network_sets_resources_at_boot(self):
        make = runpy.run_path(str(TOOLS/"set-folder.py"))["network_archive"]
        with tempfile.TemporaryDirectory() as tmp:
            store = Path(tmp)/"AppStore.psi"
            def fixture(defaults):
                with ZipFile(store, "w") as package:
                    action = {"service":"appstore", "method":"initpreadded", "data":{"apps":defaults}}
                    package.writestr("script/postinstall.json", json.dumps([action]))
            home = Path(tmp)/"Home.psi"
            logo = (TOOLS.parent/"home/ui/public/psinet.png").read_bytes()
            # PSIO pjsonEncode(PjsonObject([["name", "Psinet"]])).
            profile = bytes.fromhex("c0006e616d65905073696e6574d500040100")
            def brand(picture):
                with ZipFile(home, "w") as z:
                    z.writestr("site/home/psinet.png", picture)
                    z.writestr("site/home/network-profile.pjson", profile)
            brand(logo)
            fixture(["tokens", "vserver", "appstore"])
            archive = make("{}", store, home)
            self.assertEqual(archive, make("{}", store, home))
            featured = ["chat", "pside"]
            with ZipFile(io.BytesIO(make("{}", store, home, featured))) as z:
                self.assertEqual(json.loads(z.read("script/postboot.json"))[-1], {
                    "sender": "appstore", "service": "appstore", "method": "setFeatured",
                    "data": {"apps": featured},
                })
            with ZipFile(io.BytesIO(archive)) as z:
                actions = json.loads(z.read("script/postboot.json"))
                self.assertEqual(actions[:2], [
                    dict(sender="appstore", service="appstore", method="setPreAdded",
                         data={"apps": ["tokens", "fuel", "appstore"]}),
                    dict(sender="vserver", service="appstore", method="unlist", data={}),
                ])
            self.assertEqual([(a["sender"], a["service"], a["method"]) for a in actions[2:]], [
                ("accounts", "accounts", "preapproveAcc"),
                ("branding", "branding", "setNetworkName"),
                ("branding", "branding", "setLogo"),
                ("branding", "branding", "setProfile"),
                ("branding", "sites", "storeSys"),
                ("http", "http", "setFrontPage"),
            ])
            self.assertEqual(actions[2]["data"], {"name": "psinet"})
            self.assertEqual(actions[3]["data"], actions[2]["data"])
            self.assertEqual(bytes.fromhex(actions[4]["data"]["content"]), logo)
            self.assertEqual(bytes.fromhex(actions[5]["data"]["document"]), profile)
            self.assertEqual(actions[6]["data"], dict(path="/network_logo", contentType="image/png",
                             contentEncoding=None, content=logo.hex()))
            self.assertEqual(actions[7]["data"], {"app": "www"})
            update = runpy.run_path(str(TOOLS/"set-folder.py"))["branding_actions"]
            self.assertEqual(update(home, initial=False), actions[4:7])
            with_token = update(home, initial=False, psi_token=37)
            self.assertEqual(with_token[:-1], actions[4:7])
            self.assertEqual(with_token[-1]["data"]["token_id"], 37)
            self.assertEqual(with_token[-1]["method"], "setIcon")
            for bad in (b"", b"<html>", logo + bytes(32768)):
                brand(bad)
                with self.assertRaises(SystemExit):
                    make("{}", store, home)
            brand(logo)
            fixture(["tokens", "other"])
            with self.assertRaises(SystemExit):
                make("{}", store, home)

    def test_local_boot_uses_the_same_network(self):
        start = playground["local_chain"]
        with patch.dict(start.__globals__, run=Mock(), request=Mock()):
            start("pin")
            self.assertEqual(start.__globals__["run"].call_args_list, [
                call("sh", "tools/boot.sh", "--signup"),
                call(playground["binary"]("pin"), "install", "-a", f"http://{playground['HOST']}/",
                     "--package-source", playground["OUT"]/"set/share/psibase/packages",
                     "--package-source", playground["OUT"]/"roomlink",
                     "--local", "-y", "XTimer", "XPeers", "XIntro", "ChatRoomLink",
                     "--proxy", "unix:" + str(playground["SOCKET"])),
            ])
            self.assertEqual(start.__globals__["request"].call_args_list, [
                call("x-peers", "/channels", b'{"services":["roomlink"]}', "application/json", "PUT"),
                call("x-intro", "/streams", b'{"services":["roomlink"]}', "application/json", "PUT"),
                call("x-http", "/identity_gate", b'{"required":false}', "application/json", "PUT"),
            ])

    def test_roomlink_verifies_service_identity_and_source(self):
        verify = playground["room_package"]
        with tempfile.TemporaryDirectory() as t, patch.dict(
                verify.__globals__, OUT=Path(t), git=lambda *args: "revision"):
            repo = Path(t)/"roomlink"
            repo.mkdir()
            (repo/"chat.ref").write_text("revision")
            package = repo/"ChatRoomLink.psi"
            package.write_bytes(b"test")
            meta = {"name": "ChatRoomLink", "scope": "local", "accounts": ["roomlink"],
                    "file": package.name, "sha256": playground["digest"](package.read_bytes())}
            (repo/"index.json").write_text(json.dumps([meta]))
            self.assertEqual(verify(False)["package"], meta["sha256"])
            for field, value in (("scope", "chain"), ("name", "Other"), ("accounts", ["other"]),
                                 ("file", "../RoomLink.psi"), ("sha256", "abcd")):
                (repo/"index.json").write_text(json.dumps([{**meta, field: value}]))
                with self.assertRaises(SystemExit):
                    verify(False)
            (repo/"index.json").write_text(json.dumps([meta]))
            (repo/"chat.ref").write_text("changed")
            with self.assertRaises(SystemExit):
                verify(False)

    def test_no_ad_hoc_sets_and_no_keyed_dev_signup(self):
        for arguments in (["DevDefault"], ["--with", "extra.psi"], ["--signup"]):
            result = subprocess.run(["sh", TOOLS/"boot.sh", *arguments], env={"BOOT_KEY": "test", "HOME": "/"},
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("unsigned local" if arguments == ["--signup"] else "usage:", result.stderr)

    def test_verify_rejects_other_billing_services(self):
        verify = playground["check_network"]
        for billing in (None, "vserver"):
            with patch.dict(verify.__globals__, query=lambda *_: {"billingService": billing}):
                with self.assertRaisesRegex(SystemExit, "must name @fuel"):
                    verify("pin", {"Fuel": {}, "Home": {}})



class TestClientPackages(unittest.TestCase):
    def test_only_ui_and_client_are_replaced(self):
        package = runpy.run_path(str(TOOLS/"client-sites.py"))["package"]
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)/"base.psi"
            out = Path(tmp)/"result.psi"
            kept = {"service/tokens.wasm": b"service", "site/tokens/cli/cli.wasm.br": b"cli",
                    "site/tokens/_csp": b"policy", "script/postinstall.json": b"[]"}
            with ZipFile(base, "w") as z:
                for path, body in kept.items():
                    z.writestr(path, body)
                z.writestr("site/tokens/client/client-plugin.wasm.br", b"old")
                z.writestr("site/tokens/assets/old.js.br", b"old")
                z.writestr("site/tokens/index.html", b"old")
            files = {"client/client-plugin.wasm": b"module" * 100, "index.html": b"ok",
                     "assets/new.js": b"let x", "_immutable.txt": b"assets/new.js"}
            package(base, out, "tokens", files)
            with ZipFile(out) as z:
                for path, body in kept.items():
                    self.assertEqual(z.read(path), body)
                self.assertEqual(z.read("site/tokens/index.html"), b"ok")
                self.assertNotIn("site/tokens/assets/old.js.br", z.namelist())
                self.assertEqual(z.read("site/tokens/_immutable.txt"), b"assets/new.js")
                self.assertEqual(z.read("site/tokens/assets/new.js"), b"let x")
                module = z.read("site/tokens/client/client-plugin.wasm.br")
                self.assertEqual(subprocess.check_output(["brotli", "-dc"], input=module),
                                 files["client/client-plugin.wasm"])
            with self.assertRaisesRegex(SystemExit, "unexpected"):
                package(base, out, "tokens", {**files, "_csp": b"wrong"})


class TestPackage(unittest.TestCase):
    def setUp(self):
        wd = tempfile.TemporaryDirectory()
        self.addCleanup(wd.cleanup)
        self.root = Path(wd.name).resolve()
        self.app = dict(account="example", pin="a"*40, http="self", lists="yes")
        self.folder = self.root/"accounts/example"
        self.out = self.root/"playground/example.psi"
        self.manifest = dict(account="example", code={"server/example.wasm": ""})
        self.files = {
            "psibase.json": json.dumps(self.manifest).encode(),
            "profile.json": b'{"name":"Example","summary":"An example","category":"tools"}',
            "site/_csp": b"default-src 'self';",
            "site/index.html": b"<!doctype html>"*70,
            "source/demo.rs": b"// a comment\n"*300,
            "source/tiny": b"X",
            "server/example.schema.json": b'{"service":"example"}',
            # Empty Wasm module followed by a custom section named x.
            "server/example.wasm": b"\\0asm\\1\\0\\0\\0\\0\\x82\\x08\\x01x"+bytes(1024),
        }
        receipt = ["account example", "source apps/example", "pin "+self.app["pin"]]
        self.app["source"] = "apps/example"
        for name, data in self.files.items():
            f = self.folder/name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(data)
            receipt.append("sha256 "+hashlib.sha256(data).hexdigest()+"  "+name)
        self.folder.with_suffix(".from").write_text("\n".join(receipt)+"\n")

    def test_package_precedence_is_separate_from_git_metadata(self):
        identity = runpy.run_path(str(TOOLS/"app_package.py"))["identity"]
        self.assertEqual(identity(self.app), ("PsinetExample", "0.1.0+" + self.app["pin"]))
        self.assertEqual(identity(dict(self.app, packageVersion="0.1.1")),
                         ("PsinetExample", "0.1.1+" + self.app["pin"]))
        for value in ("0.1", "0.01.1", "0.1.1+abc", "0.1.0-beta", "", 1):
            with self.assertRaises(ValueError):
                identity(dict(self.app, packageVersion=value))

    def test_reproducible_package_and_restore(self):
        rows = build(self.app, self.folder, self.out)
        original = self.out.read_bytes()
        build(self.app, self.folder, self.out)
        self.assertEqual(self.out.read_bytes(), original)
        with ZipFile(self.out) as z:
            meta = json.loads(z.read("meta.json"))
            self.assertEqual(meta["name"], "PsinetExample")
            self.assertEqual(meta["version"], "0.1.0+" + self.app["pin"])
            self.assertEqual(z.read("service/example.wasm"), self.files["server/example.wasm"])
            self.assertEqual(json.loads(z.read("service/example.json"))["server"], "example")
            self.assertEqual(z.read("script/postinstall.json"), z.read("script/postboot.json"))
            for key in ("site/_csp", "source/tiny", "psibase.json", "profile.json"):
                self.assertEqual(z.read("site/example/"+key), self.files[key])
            for key in ("site/index.html", "source/demo.rs", "server/example.wasm"):
                self.assertNotIn("site/example/"+key, z.namelist())
                self.assertLess(len(z.read("site/example/"+key+".br")), len(self.files[key]))
            for row in rows:
                f = self.root/"stored"/row["storedPath"]
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(z.read("site/example/"+row["storedPath"]))
        restored = self.root/"restored"
        restore(self.out.with_suffix(".json"), self.root/"stored", restored)
        self.assertEqual({p.relative_to(restored).as_posix(): p.read_bytes()
                          for p in restored.rglob("*") if p.is_file()}, self.files)

    def test_install_steps_are_sent_in_order_before_the_listing(self):
        steps = [dict(service="example", method="init"),
                 dict(service="branding", method="setTitle", arguments=dict(title="Example", pages=[1, 2]))]
        listed = dict(sender="example", service="appstore", method="listIfReady",
                      data=dict(folder="/site", name="Example", line="An example", category="tools"))
        sent = [dict(sender="example", service="example", method="init", data={}),
                dict(sender="example", service="branding", method="setTitle",
                     data=dict(title="Example", pages=[1, 2]))]

        def scripts(app, install):
            (self.folder/"psibase.json").write_text(json.dumps(dict(self.manifest, install=install)))
            build(app, self.folder, self.out)
            with ZipFile(self.out) as z:
                return {name[7:-5]: json.loads(z.read(name)) for name in z.namelist()
                        if name.startswith("script/")}

        self.assertEqual(scripts(self.app, steps), dict(postinstall=sent+[listed], postboot=[listed]))
        self.assertEqual(scripts(dict(self.app, lists="no"), steps), dict(postinstall=sent))
        self.assertEqual(scripts(dict(self.app, lists="no"), []), {})
        for wrong in ({}, [["init"]], [dict(method="init")], [dict(service="example", method=1)],
                      [dict(service="example", method="init", sender="other")],
                      [dict(service="example", method="init", arguments=["x"])]):
            with self.subTest(wrong=wrong), self.assertRaisesRegex(ValueError, "invalid install step"):
                scripts(self.app, wrong)

    def test_only_a_packaging_change_can_skip_recompilation(self):
        build(self.app, self.folder, self.out)
        receipt = {f.name: hashlib.sha256(f.read_bytes()).hexdigest()
                   for f in (self.folder.with_suffix(".from"), self.out, self.out.with_suffix(".json"))}
        receipt.update(formula=self.app)
        run_build = playground["build_apps"]
        current = playground["recipe"]()
        history = self.root/"previous.json"
        compiler, packager = Mock(), Mock(return_value=[])
        with patch.dict(run_build.__globals__, OUT=self.root, PACKAGES=self.out.parent,
                        BUILD=history, SDK=self.out, run=compiler, pack=packager):
            for changed, compiles, packs in [
                (None, 0, 0), ("tools/app_package.py", 0, 1),
                ("tools/accounts.sh", 1, 1), ("psinet.lock", 1, 1), ("extra", 1, 1)
            ]:
                with self.subTest(changed=changed):
                    recipe = current if not changed else {**current, changed: "old"}
                    history.write_text(json.dumps(dict(recipe=recipe, apps={"example": receipt})))
                    compiler.reset_mock()
                    packager.reset_mock()
                    run_build([self.app], 1, False)
                    self.assertEqual(compiler.call_count, compiles)
                    self.assertEqual(packager.call_count, packs)

    def test_tester_swap_preserves_every_other_locked_input(self):
        project = playground["only_tester_changed"]
        sdk = b'[[file]]\nname="sdk"\nbytes=42\n'
        old = sdk + b'[[file]]\nname="psitestw-1234567890.wasm"\n'
        new = old.replace(b"1234567890", b"123456789a")
        before = {"psinet.lock": hashlib.sha256(old).hexdigest(), "tester.lock": "a", "tool": "x"}
        history = {"psinet": "0"*40, "recipe": before}
        current = {"psinet.lock": hashlib.sha256(new).hexdigest(), "tester.lock": "b", "tool": "x"}
        show = Mock(return_value=Mock(returncode=0, stdout=old))
        with patch.dict(project.__globals__, ROOT=self.root, run=show):
            lock = self.root/"psinet.lock"
            lock.write_bytes(new)
            self.assertTrue(project(history, current))
            self.assertFalse(project(history, {**current, "tool": "y"}))
            lock.write_bytes(new.replace(b"42", b"43"))
            self.assertFalse(project(history, current))
            lock.write_bytes(new)
            show.return_value.stdout = old + b"# drift"
            self.assertFalse(project(history, current))

    def test_only_chain_suites_rebuild_for_a_tester_change(self):
        run_build = playground["build_apps"]
        compiler = Mock()
        current = playground["recipe"]()
        history = self.root/"previous.json"
        history.write_text(json.dumps(dict(recipe=current, apps={})))
        with patch.dict(run_build.__globals__, OUT=self.root, PACKAGES=self.out.parent, ROOT=self.root,
                        BUILD=history, SDK=history, run=compiler, pack=Mock(return_value=[]),
                        recipe=lambda: current, only_tester_changed=lambda *_: True,
                        reusable=lambda *_: True, check_files=lambda *_: None):
            app = {**self.app, "source": "app"}
            suite = self.root/"app/tests/suite.json"
            suite.parent.mkdir(parents=True, exist_ok=True)
            suite.write_text("{}")
            run_build([app], 1, False)
            compiler.assert_not_called()
            suite.write_text('{"rustTests": {}}')
            run_build([app], 1, False)
            compiler.assert_called_once()

    def test_cache_rejects_drift(self):
        build(self.app, self.folder, self.out)
        check = playground["reusable"]
        state = check.__globals__
        before = state["OUT"], state["PACKAGES"]
        try:
            state["OUT"], state["PACKAGES"] = self.root, self.out.parent
            receipt = {f.name: hashlib.sha256(f.read_bytes()).hexdigest()
                       for f in playground["artifacts"]("example")}
            receipt.update(formula=self.app)
            self.assertTrue(check(self.app, receipt))
            self.assertFalse(check(dict(self.app, pin="b"*40), receipt))
            self.assertFalse(check(dict(self.app, lists="no"), receipt))
            (self.folder/"source/tiny").write_bytes(b"Y")
            with self.assertRaises(SystemExit):
                check(self.app, receipt)
            self.out.write_bytes(b"invalid")
            self.assertFalse(check(self.app, receipt))
        finally:
            state["OUT"], state["PACKAGES"] = before

    def test_refuse_mismatched_service(self):
        (self.folder/"server/example.schema.json").write_text('{"service":"other"}')
        with self.assertRaises(ValueError):
            build(self.app, self.folder, self.out)

    def test_encoded_sdk_is_preserved(self):
        path = self.folder/"site/sdk/tool.wasm.br"
        path.parent.mkdir(parents=True, exist_ok=True)
        encoded = subprocess.check_output(["brotli", "-q", "3", "-c"], input=b"input" * 30000)
        path.write_bytes(encoded)
        rows = build(self.app, self.folder, self.out)
        row = next(r for r in rows if r["path"] == "site/sdk/tool.wasm.br")
        self.assertEqual(row["storedPath"], row["path"])
        with ZipFile(self.out) as z:
            self.assertEqual(z.read("site/example/" + row["storedPath"]), encoded)
        path.with_suffix("").write_bytes(b"other bytes")
        with self.assertRaises(ValueError):
            build(self.app, self.folder, self.out)
        path.with_suffix("").unlink()
        path.write_bytes(b"not Brotli")
        with self.assertRaises(ValueError):
            build(self.app, self.folder, self.out)

    def test_no_ambiguous_brotli_names(self):
        (self.folder/"source/demo.rs.br").write_bytes(b"not a stream")
        with self.assertRaises(ValueError):
            build(self.app, self.folder, self.out)


if __name__ == "__main__":
    unittest.main()
