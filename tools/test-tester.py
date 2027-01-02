"""The tester's package list does not depend on which app checkouts happen to be there."""
import json
import runpy
import shutil
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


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


if __name__ == "__main__":
    unittest.main()
