"""The tester's package list does not depend on which app checkouts happen to be there,
and its packages of the pin do not depend on what the checkout built."""
import hashlib
import json
import runpy
import shutil
import tarfile
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
PIN = "ab" * 20


class Suites(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        (self.root/"tools").mkdir()
        shutil.copyfile(HERE/"tester.py", self.root/"tools/tester.py")
        (self.root/"formula.toml").write_text(
            '[[account]]\naccount = "fuel"\nsource = "fuel"\n'
            '[[account]]\naccount = "one"\nsource = "apps/one"\n'
            '[[catalog.account]]\naccount = "two"\nsource = "apps/two"\n')
        self.app("one", ["Tokens", "One"])
        self.named = runpy.run_path(str(self.root/"tools/tester.py"))["named"]

    def app(self, name, packages=None):
        folder = self.root/"apps"/name
        (folder/"tests").mkdir(parents=True)
        (folder/".git").write_text("gitdir: elsewhere\n")
        if packages is not None:
            (folder/"tests/suite.json").write_text(json.dumps({"rustTests": {"packages": packages}}))

    def test_a_catalog_app_that_is_not_checked_out_is_refused(self):
        with self.assertRaisesRegex(SystemExit, "apps/two is not checked out"):
            self.named()

    def test_a_catalog_suite_names_packages_too(self):
        self.app("two", ["Tokens", "Fuel", "Two"])
        self.assertEqual(self.named(), ["XDefault", "TestDefault", "Tokens", "Tokens", "Fuel"])

    def test_an_app_without_a_suite_names_none(self):
        self.app("two")
        self.assertEqual(self.named(), ["XDefault", "TestDefault", "Tokens"])


class Packages(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp()).resolve()
        self.addCleanup(shutil.rmtree, self.root)
        (self.root/"tools").mkdir()
        shutil.copyfile(HERE/"tester.py", self.root/"tools/tester.py")
        (self.root/"formula.toml").write_text(
            '[[account]]\naccount = "one"\nsource = "apps/one"\n[catalog]\naccount = []\n')
        (self.root/"apps/one/tests").mkdir(parents=True)
        (self.root/"apps/one/.git").write_text("gitdir: elsewhere\n")
        (self.root/"apps/one/tests/suite.json").write_text(json.dumps({"rustTests": {"packages": ["Tokens", "One"]}}))
        self.lock(PIN[:10])
        (self.root/"out/fetched").mkdir(parents=True)
        (self.root/"out/fetched"/f"psitestw-{PIN[:10]}.wasm").write_bytes(b"tester")
        self.published = self.root/"out/tester-packages"/PIN[:10]
        self.tool = runpy.run_path(str(self.root/"tools/tester.py"))

    def lock(self, pin):
        (self.root/"psinet.lock").write_text(
            f'[[file]]\nname = "psitestw-{PIN[:10]}.wasm"\nsha256 = "11"\n'
            f'[[file]]\nname = "tester-packages-{pin}.tar.gz"\nsha256 = "22"\n'
            f'unpack = "tester-packages/{pin}"\n')

    def packages(self, folder, built=b""):
        """A set of five: a suite names Tokens, which needs Nft; none names Docs."""
        folder.mkdir(parents=True)
        entries = []
        for name, depends in (("Docs", []), ("Nft", []), ("Tokens", ["Nft"]), ("TestDefault", []), ("XDefault", [])):
            data = name.encode() + built
            (folder/(name + ".psi")).write_bytes(data)
            entries.append({"name": name, "file": name + ".psi", "sha256": hashlib.sha256(data).hexdigest(),
                            "depends": [{"name": d} for d in depends]})
        (folder/"index.json").write_text(json.dumps(entries))

    def test_the_pins_packages_are_the_locked_ones_whatever_was_built_here(self):
        self.packages(self.published)
        self.packages(self.root/"out/cache"/PIN/"share/psibase/packages", b", built here")
        file, theirs, ours = self.tool["make"](self.root/"made", PIN)
        self.assertEqual((file["sha256"], theirs, ours), ("22", 4, 0))
        index = json.loads((self.root/"made/index.json").read_bytes())
        self.assertEqual([e["name"] for e in index], ["Nft", "Tokens", "TestDefault", "XDefault"])
        for entry in index:
            self.assertEqual((self.root/"made"/entry["file"]).read_bytes(), entry["name"].encode())
        self.assertEqual((self.root/"made/psitestw.wasm").read_bytes(), b"tester")
        self.assertFalse((self.root/"made/Docs.psi").exists())

    def test_a_pin_that_moved_without_its_packages_is_refused(self):
        self.lock("0" * 10)
        self.packages(self.root/"out/tester-packages"/("0" * 10))
        with self.assertRaisesRegex(SystemExit, "psinet.lock names tester-packages-0000000000.tar.gz, and the pin"):
            self.tool["make"](self.root/"made", PIN)

    def test_a_suite_naming_a_package_the_archive_lacks_is_refused(self):
        self.packages(self.published)
        (self.root/"apps/one/tests/suite.json").write_text(json.dumps({"rustTests": {"packages": ["Sites", "One"]}}))
        with self.assertRaisesRegex(SystemExit, "a suite names Sites: the pin's packages here hold none of that name"):
            self.tool["make"](self.root/"made", PIN)

    def test_the_archive_holds_what_a_tester_holds_and_no_owner_or_time(self):
        built = self.root/"set"
        self.packages(built/"share/psibase/packages")
        (built/"BUILT-FROM").write_text(PIN + "\n")
        name = f"tester-packages-{PIN[:10]}.tar.gz"
        (self.root/"again").mkdir()
        self.assertEqual(self.tool["inputs"](self.root/name, built, PIN), 4)
        self.tool["inputs"](self.root/"again"/name, built, PIN)
        self.assertEqual((self.root/name).read_bytes(), (self.root/"again"/name).read_bytes())
        with tarfile.open(self.root/name) as tar:
            members = tar.getmembers()
            self.assertEqual([m.name for m in members],
                             ["index.json", "BUILT-FROM", "Nft.psi", "Tokens.psi", "TestDefault.psi", "XDefault.psi"])
            self.assertEqual({(m.uid, m.gid, m.uname, m.gname, m.mtime) for m in members}, {(0, 0, "", "", 0)})
            self.published.mkdir(parents=True)
            tar.extractall(self.published, filter="data")
        self.assertEqual(self.tool["make"](self.root/"made", PIN)[1:], (4, 0))
        with self.assertRaisesRegex(SystemExit, "the archive of this pin is named " + name):
            self.tool["inputs"](self.root/"other.tar.gz", built, PIN)


if __name__ == "__main__":
    unittest.main()
