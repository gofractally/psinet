"""The tester lock covers everything the Rust test boot installs."""
import hashlib
import json
from pathlib import Path
import runpy
import tempfile
import unittest
import zipfile

HERE = Path(__file__).resolve().parent
for_chain = runpy.run_path(str(HERE/"tester.py"))["for_chain"]
sha = runpy.run_path(str(HERE/"set-folder.py"))["sha256_of"]


class TesterPackages(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)

    def project(self, name, script="accounts", wasm=b"wasm", expected=None):
        source, result = self.root/name, self.root/(name + ".psi")
        contents = {
            "meta.json": b"{}",
            "script/postinstall.json": json.dumps([{"service": script}]).encode(),
            "service/test.wasm": wasm,
            "service/test.json": b"schema",
            "site/test/widget.js": name.encode(),
            "data/test/widget.wasm": name.encode(),
        }
        with zipfile.ZipFile(source, "w") as z:
            for member in sorted(contents, reverse=name=="b"):
                z.writestr(member, contents[member])
        before = source.read_bytes()
        for_chain(source, result, sha, expected or hashlib.sha256(before).hexdigest())
        self.assertEqual(before, source.read_bytes())
        return result

    def test_two_workspaces_same_test_chain(self):
        a = self.project("a")
        self.assertEqual(a.read_bytes(), self.project("b").read_bytes())
        with zipfile.ZipFile(a) as z:
            self.assertEqual(set(z.namelist()), {"script/postinstall.json", "meta.json",
                                                "service/test.json", "service/test.wasm"})
            self.assertEqual(z.read("service/test.wasm"), b"wasm")
        self.assertNotEqual(a.read_bytes(), self.project("c", wasm=b"updated").read_bytes())

    def test_sites_postinstall_preserves_complete_package(self):
        result = self.project("original", script="sites")
        self.assertEqual(result.read_bytes(), (self.root/"original").read_bytes())

    def test_check_before_projecting(self):
        with self.assertRaisesRegex(SystemExit, "checksum mismatch"):
            self.project("damaged", expected="00"*32)
        self.assertFalse((self.root/"damaged.psi").exists())


if __name__ == "__main__":
    unittest.main()
