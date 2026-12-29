"""Offline tests. Run python3 tools/test-restore-app.py with brotli on PATH."""
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest

restore = runpy.run_path(str(Path(__file__).with_name("restore-app.py")))["restore"]


def compress(data):
    return subprocess.run(["brotli", "-c"], input=data, stdout=subprocess.PIPE, check=True).stdout


def entry(path, data, stored=None):
    name = path if stored is None else path + ".br"
    if stored is None:
        stored = data
    return dict(path=path, size=len(data), sha256=sha256(data).hexdigest(),
                storedPath=name, storedSize=len(stored), storedSha256=sha256(stored).hexdigest())


class TestRestore(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.src, self.out = self.base / "stored", self.base / "out"
        self.src.mkdir()
        self.manifest = self.base / "manifest.json"
        self.files = []

    def add(self, path, data, stored=None):
        row = entry(path, data, stored)
        self.files.append(row)
        target = self.src / row["storedPath"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data if stored is None else stored)
        return target

    def run_restore(self):
        self.manifest.write_text(json.dumps(dict(format=1, files=self.files)))
        return restore(self.manifest, self.src, self.out)

    def reject(self):
        with self.assertRaises((ValueError, OSError)):
            self.run_restore()
        self.assertFalse(os.path.lexists(self.out))

    def test_roundtrip(self):
        payload = b"\xef\xbb\xbf" + b"test\x00" * 40000
        encoded = compress(payload)
        self.add("source/main.rs", payload, encoded)
        self.add("source/pside.lock", b"{}")
        self.add("site/sdk/tool.wasm.br", encoded)
        self.add("site/app.js", payload, encoded)
        self.add("site/empty", b"")
        self.assertEqual(self.run_restore(), 5)
        for row, data in zip(self.files, [payload, b"{}", encoded, payload, b""]):
            self.assertEqual((self.out / row["path"]).read_bytes(), data)

    def test_paths_and_aliases(self):
        self.add("site/a", b"test")
        for name in ["site/a", "site/a.br", "SITE/a", "Site/b", "site", "site/a/child",
                     "site//a", "site/a.", "../outside", "/tmp/x", "dir/../x", r"C:\x",
                     "x\x00", " x", "site/\ufeffa", "site/\u202eab", "site/%2e%2e/x"]:
            with self.subTest(name=name):
                self.files[1:] = [entry(name, b"test")]
                self.reject()
        self.files[1:] = [dict(entry("site/b", b"test"), storedPath="../other")]
        self.reject()

    def test_inventory_and_bom(self):
        self.add("a", b"a")
        data = json.dumps(dict(format=1, files=self.files)).encode()
        for malformed in [b"\xef\xbb\xbf" + data, data.replace(b'"format":', b'"format":1,"format":'),
                          data.replace(b'"path":', b'"path":"a","path":'),
                          data.replace(b'"format": 1', b'"format": true')]:
            self.manifest.write_bytes(malformed)
            with self.assertRaises(ValueError):
                restore(self.manifest, self.src, self.out)
            self.assertFalse(self.out.exists())

    def test_length_hash_and_decode_limits(self):
        self.add("before", b"valid")
        raw = b"x" * 2000000
        packed = compress(raw)
        f = self.add("a", raw, packed)
        for k, value in [("size", 1), ("size", len(raw) + 1), ("size", True),
                         ("size", 1 << 31), ("storedSize", 1), ("sha256", "0" * 64),
                         ("storedSha256", "1" * 64)]:
            with self.subTest(field=k, value=value):
                self.files[-1] = dict(entry("a", raw, packed), **{k: value})
                self.reject()
        for broken in [packed[:-1], packed + b"bad", b"junk"]:
            f.write_bytes(broken)
            self.files[-1] = entry("a", raw, broken)
            self.reject()

    def test_exact_tree(self):
        f = self.add("a", b"a")
        other = self.src / "extra"
        other.write_bytes(b"")
        self.reject()
        other.unlink()
        f.write_bytes(b"b")
        self.reject()
        f.unlink()
        self.reject()
        os.mkfifo(f)
        self.reject()

    def test_symlinks_and_destination(self):
        f = self.add("dir/a", b"a")
        other = self.base / "other"
        other.mkdir()
        (other / "a").write_bytes(b"a")
        f.unlink()
        f.symlink_to(other / "a")
        self.reject()
        f.unlink()
        f.parent.rmdir()
        f.parent.symlink_to(other)
        self.reject()
        f.parent.unlink()
        f.parent.mkdir()
        f.write_bytes(b"a")
        self.out.symlink_to(other)
        with self.assertRaises((ValueError, OSError)):
            self.run_restore()
        self.out = self.out / "sub"
        self.reject()
        self.assertEqual(list(other.iterdir()), [other / "a"])
        self.out = self.base / "existing"
        self.out.mkdir()
        with self.assertRaises((ValueError, OSError)):
            self.run_restore()
        self.assertEqual(list(self.out.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
