"""The SDK verifies the whole tester. The build also verifies the service provenance."""
import hashlib
import io
import json
from pathlib import Path
import runpy
import tempfile
import unittest
import zipfile
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parent
tester = runpy.run_path(str(TOOLS/"tester.py"))


def package(*, client=b"published", account="example", code=b"service", script=b"[]"):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        z.writestr("meta.json", b"{}")
        z.writestr("script/postinstall.json", script)
        z.writestr("service/example.wasm", code)
        z.writestr("service/example.json", b"schema")
        if account:
            z.writestr(f"site/{account}/plugin.wasm", client)
        z.writestr("data/host/test.wasm", b"host")
    return data.getvalue()


class TesterPackages(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.folder = self.root/"made"
        self.folder.mkdir()
        (self.folder/"index.json").write_bytes(b'[{"file":"Example.psi"}]')
        (self.folder/"Example.psi").write_bytes(package(client=b"local"))
        (self.folder/"psitestw.wasm").write_bytes(b"engine")

    def apply(self, **kw):
        path = self.root/"snapshot.zip"
        with zipfile.ZipFile(path, "w") as z:
            z.writestr("Example.psi", package(**kw))
            z.writestr("index.json", b'[{"file":"Example.psi"}]')
        tester["apply_snapshot"](self.folder, path)

    def test_different_diagnostic_paths_restore_all_files(self):
        self.apply()
        self.assertEqual((self.folder/"Example.psi").read_bytes(), package())
        self.assertEqual((self.folder/"psitestw.wasm").read_bytes(), b"engine")

    def test_no_change_to_service_script_or_site_ownership(self):
        for change in (dict(code=b"other"), dict(script=b"[{}]"), dict(account="other"), dict(account="")):
            with self.subTest(change=change), self.assertRaisesRegex(SystemExit, "differ"):
                self.apply(**change)

    def test_incomplete_fixture(self):
        (self.folder/"Extra.psi").write_bytes(package())
        with self.assertRaisesRegex(SystemExit, "pin or suites"):
            self.apply()

    def test_lock_refuses_corrupt_or_wrong_pin(self):
        fetch = self.root/"out/fetched"
        fetch.mkdir(parents=True)
        sha = hashlib.sha256(b"valid").hexdigest()
        name = f"tester-packages-0123456789-{sha[:16]}.zip"
        (self.root/"psinet.lock").write_text(
            f'[[file]]\nname = "{name}"\nsha256 = "{sha}"\nbytes = 5\n')
        path = fetch/name
        path.write_bytes(b"valid")
        read = tester["snapshot"]
        with patch.dict(read.__globals__, ROOT=self.root, OUT=self.root/"out"):
            self.assertEqual(read("0123456789"), path)
            with self.assertRaisesRegex(SystemExit, "pin and digest"):
                read("1234567890")
            path.write_bytes(b"wrong")
            with self.assertRaisesRegex(SystemExit, "damaged"):
                read("0123456789")


if __name__ == "__main__":
    unittest.main()
