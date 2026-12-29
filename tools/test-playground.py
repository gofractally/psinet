"""Offline package and cache regressions. Run python3 -I tools/test-playground.py."""
import hashlib
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

TOOLS = Path(__file__).resolve().parent
build = runpy.run_path(str(TOOLS/"app_package.py"))["build_package"]
restore = runpy.run_path(str(TOOLS/"restore-app.py"))["restore"]
playground = runpy.run_path(str(TOOLS/"playground.py"))


class TestNetwork(unittest.TestCase):
    def test_select_resources_once(self):
        select = playground["store_actions"]
        previous = ["tokens", "vserver", "appstore"]
        expected = ["tokens", "fuel", "appstore"]
        self.assertEqual(select(previous, True), [
            dict(sender="appstore", service="appstore", method="setPreAdded", data={"apps": expected}),
            dict(sender="vserver", service="appstore", method="unlist", data={}),
        ])
        self.assertEqual(select(expected, False), [])
        self.assertEqual(select(["tokens", "appstore"], None)[0]["data"]["apps"],
                         ["tokens", "appstore", "fuel"])
        self.assertEqual(select([*expected, "vserver"], None)[0]["data"]["apps"], expected)

    def test_never_fall_back_to_free_mode(self):
        start = playground["local_chain"]
        events = []
        def command(*args, **kwargs):
            events.append(args[1])
            if "push" in args:
                self.assertEqual(json.loads(kwargs["input"])[0]["method"], "setPreAdded")
        def response(account, path, *args):
            return b'{"open":true}' if account == "x-signup" else b''
        def query(account, document):
            if account == "transact":
                return {"billingService": billing}
            return {"preAdded": ["vserver"], "app": {"card": {}}}
        with patch.dict(start.__globals__, run=command, query=query, request=response,
                        deploy=lambda *args: events.append("install")):
            for billing in (None, "vserver"):
                with self.assertRaisesRegex(SystemExit, "did not boot with Fuel"):
                    start([], "pin", {"Fuel": {}, "Home": {}})
                self.assertNotIn("push", events)
            events.clear()
            billing = "fuel"
            start([], "pin", {"Fuel": {}, "Home": {}})
            self.assertEqual(events, ["install", "push", "tools/signup.sh"])

    def test_verify_rejects_mismatched_mode(self):
        verify = playground["check_network"]
        with patch.dict(verify.__globals__, query=lambda *_: {"billingService": "fuel"}):
            with self.assertRaisesRegex(SystemExit, "without a billing service"):
                verify("pin", {})
        with patch.dict(verify.__globals__, query=lambda *_: {"billingService": None}):
            with self.assertRaisesRegex(SystemExit, "must name @fuel"):
                verify("pin", {"Fuel": {}, "Home": {}})
            self.assertIsNone(verify("pin", {}))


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

    def test_reproducible_package_and_restore(self):
        rows = build(self.app, self.folder, self.out)
        original = self.out.read_bytes()
        build(self.app, self.folder, self.out)
        self.assertEqual(self.out.read_bytes(), original)
        with ZipFile(self.out) as z:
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

    def test_no_ambiguous_brotli_names(self):
        (self.folder/"source/demo.rs.br").write_bytes(b"not a stream")
        with self.assertRaises(ValueError):
            build(self.app, self.folder, self.out)


if __name__ == "__main__":
    unittest.main()
