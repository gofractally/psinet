"""Check the release size report against the packer itself."""
import json
from pathlib import Path
import runpy
import tempfile
import unittest

size = runpy.run_path(str(Path(__file__).with_name("bundle-size.py")))
compare = size["compare"]


class Sizes(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.app = self.root / "release"
        (self.app / "source").mkdir(parents=True)
        (self.app / "psibase.json").write_text('{"account":"test"}')
        (self.app / "source/demo.ts").write_bytes(b"abc" * 10000)
        self.archive = self.root / "app.psi"
        size["packer"]["build_package"](
            {"account": "test", "pin": "a" * 40, "packageVersion": "1.0.0"}, self.app, self.archive)

    def test_archived_and_unpacked(self):
        result = compare(self.archive, self.app)
        self.assertEqual(result["before"], result["after"])
        self.assertLess(result["before"]["folders"]["source"], 100)
        self.assertEqual(result["savedBytes"], 0)
        (self.app / "source/demo.ts").unlink()
        result = compare(self.archive, self.app)
        self.assertEqual(result["savedBytes"], result["before"]["folders"]["source"])

    def test_changed_inventory(self):
        path = self.archive.with_suffix(".json")
        data = json.loads(path.read_bytes())
        data["files"][0]["storedSize"] += 1
        path.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "Inventory mismatch"):
            compare(self.archive)

    def test_different_apps(self):
        (self.app / "psibase.json").write_text('{"account":"second"}')
        with self.assertRaisesRegex(ValueError, "same account"):
            compare(self.archive, self.app)


if __name__ == "__main__":
    unittest.main()
