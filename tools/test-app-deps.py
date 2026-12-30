"""Offline integration checks. Pass an SDK with the CID resolver and a thin project."""
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
tool = runpy.run_path(str(ROOT / "tools/app-deps.py"))
resolve = tool["resolve"]
BIN = Path(sys.argv.pop(1)).resolve()
PROJECT = Path(sys.argv.pop(1)).resolve()


def files(root):
    return {p.relative_to(root): p.read_bytes() for p in root.rglob("*") if p.is_file()}


class ProviderCache(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.tmp.name)
        cls.store = cls.root / "cache"
        cls.result = cls.root / "resolved"
        cls.pins = json.loads((PROJECT / "dependencies.lock").read_text())["packages"]
        cls.mount, cls.pin = next(iter(cls.pins.items()))
        cls.cid = cls.pin["handle"]
        cls.cold = resolve(ROOT, PROJECT, cls.store, cls.result, BIN)
        # Only psidk publishes a provider cache. The optional input mirror
        # stays untouched, so create it explicitly for corruption tests.
        assert not cls.store.exists()
        assert files(cls.result) == files(PROJECT)
        for mount, pin in cls.pins.items():
            if not (cls.store / pin["handle"]).exists():
                tool["checkout"](ROOT, mount, pin, cls.store / pin["handle"])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setUp(self):
        self.work = self.root / self._testMethodName
        self.src = self.work / "src"
        self.cache = self.work / "cache"
        self.dest = self.work / "out"
        shutil.copytree(PROJECT, self.src)
        shutil.copytree(self.store, self.cache)

    def resolve(self, top=ROOT):
        return resolve(top, self.src, self.cache, self.dest, BIN)

    def change(self, edit):
        file = self.src / "dependencies.lock"
        lock = json.loads(file.read_text())
        edit(lock["packages"])
        file.write_text(json.dumps(lock))

    def test_warm_without_git(self):
        self.assertGreater(self.cold, 0)
        self.assertEqual(self.resolve(self.work), 0)
        self.assertEqual(files(self.dest), files(self.result))

    def test_missing_without_git(self):
        shutil.rmtree(self.cache / self.cid)
        with self.assertRaisesRegex(ValueError, "Cannot find"):
            self.resolve(self.work)
        self.assertFalse(self.dest.exists())

    def test_tampered_cache(self):
        item = next(p for p in (self.cache / self.cid).rglob("*") if p.is_file())
        item.write_bytes(item.read_bytes() + b"\n")
        with self.assertRaises(subprocess.CalledProcessError):
            self.resolve()
        self.assertFalse(self.dest.exists())

    def test_nested_bad_package_keeps_entire_result_unpublished(self):
        # The first package will resolve from Git. A second, nested request
        # carries an incorrect digest, so even the first must stay unstaged.
        mount = "deps/transact"
        pin = self.pins[mount]
        bad = pin.copy()
        cid = pin["handle"]
        bad["handle"] = cid[:10] + ("b" if cid[10] == "a" else "a") + cid[11:]
        (self.src / "providers").mkdir()
        (self.src / "providers/dependencies.lock").write_text(json.dumps(
            {"format": 1, "interfaces": {}, "libraries": {}, "packages": {mount: bad}}))
        shutil.rmtree(self.cache / pin["handle"])
        before = files(self.src)
        with self.assertRaises(subprocess.CalledProcessError):
            self.resolve()
        self.assertEqual(before, files(self.src))
        self.assertFalse((self.cache / pin["handle"]).exists())
        self.assertFalse(self.dest.exists())

    def test_unexpected_file(self):
        (self.cache / self.cid / "surprise.txt").write_bytes(b"")
        with self.assertRaises(subprocess.CalledProcessError):
            self.resolve()
        self.assertFalse(self.dest.exists())

    def test_wrong_digest_from_git(self):
        other = next(p["handle"] for p in self.pins.values() if p["handle"] != self.cid)
        shutil.rmtree(self.cache / other)
        self.change(lambda pins: pins[self.mount].update(handle=other))
        with self.assertRaises(subprocess.CalledProcessError):
            self.resolve()
        self.assertFalse((self.cache / other).exists())
        self.assertFalse(self.dest.exists())

    def test_nonlocal_path(self):
        self.change(lambda pins: pins.update({"deps/../outside": self.pin}))
        with self.assertRaisesRegex(ValueError, "Invalid dependency"):
            self.resolve()
        self.assertFalse(self.dest.exists())

    def test_nonmatching_revision(self):
        shutil.rmtree(self.cache / self.cid)
        self.change(lambda pins: pins[self.mount].update(revision="0" * 40))
        with self.assertRaisesRegex(ValueError, "Cannot find"):
            self.resolve()
        self.assertFalse(self.dest.exists())

    def test_cache_link(self):
        shutil.rmtree(self.cache / self.cid)
        (self.cache / self.cid).symlink_to(self.store / self.cid)
        with self.assertRaisesRegex(ValueError, "plain directory"):
            self.resolve()
        self.assertFalse(self.dest.exists())

    def test_already_present_output(self):
        self.dest.mkdir()
        with self.assertRaisesRegex(ValueError, "Output already exists"):
            self.resolve()


if __name__ == "__main__":
    unittest.main()
