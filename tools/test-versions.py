#!/usr/bin/env python3
"""Exercise the package upgrade check with disposable local Git repositories."""
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest

TOOLS = Path(__file__).resolve().parent


def row(pin="a", version=None, account="example"):
    field = "" if version is None else f'packageVersion = "{version}"\n'
    return (f'[[account]]\naccount = "{account}"\nsource = "apps/{account}"\n'
            f'pin = "{pin * 40}"\n' + field)


class Versions(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "repo"
        (self.root / "tools").mkdir(parents=True)
        for name in ("app_package.py", "check-versions.py"):
            shutil.copyfile(TOOLS / name, self.root / "tools" / name)
        self.git("init", "-q")
        self.check = runpy.run_path(str(self.root / "tools/check-versions.py"))["check"]

    def git(self, *args):
        return subprocess.check_output(
            ["git", "-c", "user.name=Fixture", "-c", "user.email=test@example.invalid",
             "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", *args],
            cwd=self.root, text=True).strip()

    def commit(self, text, path="formula.toml"):
        (self.root / path).write_text(text)
        self.git("add", ".")
        self.git("commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD")

    def cli(self, *args):
        return subprocess.run([sys.executable, "-I", self.root / "tools/check-versions.py", *args],
                              capture_output=True, text=True)

    def test_stale_default_survives_other_edits_until_corrected(self):
        first = self.commit(row())
        self.commit(row("b"))
        self.commit("An unrelated change", "README")
        with self.assertRaisesRegex(SystemExit, f"@example: packageVersion 0.1.0.*{first[:12]}"):
            self.check()
        self.commit(row("b") + row("c", account="other"))
        with self.assertRaisesRegex(SystemExit, "@example"):
            self.check()
        self.commit(row("b", "0.1.1") + row("c", account="other"))
        self.check()

    def test_numeric_order_and_unchanged_pin(self):
        self.commit(row(version="0.1.9"))
        self.commit(row("b", "0.1.10"))
        self.check()
        self.commit(row("b", "0.1.8"))
        with self.assertRaisesRegex(SystemExit, "does not upgrade 0.1.10"):
            self.check()
        self.commit(row("b", "0.2.0"))
        self.check()

    def test_working_tree_and_explicit_base(self):
        base = self.commit(row())
        (self.root / "formula.toml").write_text(row("b"))
        with self.assertRaisesRegex(SystemExit, "Increase packageVersion"):
            self.check()
        result = self.cli("--base", base)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("@example", result.stderr)
        self.assertNotEqual(self.cli("--base", "unknown-revision").returncode, 0)
        (self.root / "formula.toml").write_text(row("b", "0.1.1"))
        self.assertEqual(self.cli("--base", base).returncode, 0)

    def test_new_sdk_account_and_non_sdk_rows(self):
        fuel = '[[account]]\naccount = "fuel"\nsource = "fuel"\n'
        self.commit(fuel + row().replace("[[account]]", "[[catalog.account]]"))
        self.commit(fuel + row("b"))
        self.check()

    def test_shallow_clone_uses_available_history(self):
        missing = self.commit(row())
        self.commit(row("b", "0.1.1"))
        clone = self.root.parent / "shallow"
        self.git("clone", "--quiet", "--no-local", "--depth=1", ".", str(clone))
        self.root = clone
        result = self.cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("shallow history", result.stderr)
        self.assertNotEqual(self.cli("--base", missing).returncode, 0)
        self.commit(row("c", "0.1.1"))
        self.assertIn("@example", self.cli().stderr)


if __name__ == "__main__":
    unittest.main()
