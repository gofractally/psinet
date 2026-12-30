"""Offline tests for the Psinet platform selector. No compiler or network."""
import json
import os
from pathlib import Path
import runpy
import shutil
import tempfile
import unittest
from unittest.mock import patch

pg = runpy.run_path(str(Path(__file__).with_name("playground.py")))
deps = pg["deps"]


class PlatformSelection(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.top = Path(work.name)
        self.src = self.top/"apps/demo"
        self.out = self.top/"resolved"
        self.selection = self.top/"platform.lock"
        self.first = dict(format=1, handle="bafybei"+"a"*52, abi="a"*64)
        self.next = dict(self.first, handle="bafybei"+"b"*52)
        self.cache = self.top/"platforms-v1"
        self.select(self.first)
        self.platform(self.first)
        self.project("", "units")
        env = patch.dict(os.environ, PSIDK_DEPENDENCY_CACHE=str(self.top))
        env.start()
        self.addCleanup(env.stop)

    def project(self, name, profile):
        root = self.src/name
        root.mkdir(parents=True, exist_ok=True)
        (root/"app.toml").write_text('account = "demo"')
        (root/"pside.lock").write_text(json.dumps(dict(profile="pside-"+profile)))
        return root

    def platform(self, pin):
        folder = self.cache/pin["handle"]
        folder.mkdir(parents=True)
        # Presence tests only. psidk checks real binary hashes, ABI and CID.
        for name in deps["PLATFORM_LIBS"] | {"abi.json"}:
            (folder/name).write_bytes(b"fixture")
        return folder

    def select(self, pin):
        self.selection.write_text(json.dumps(pin))

    def resolve(self):
        return deps["resolve"](self.top, self.src, self.top/"providers",
                               self.out, self.top/"no-compiler", self.selection)

    def test_stages_all_cargo_roots_without_embedding_libraries(self):
        nested = self.project("ui/examples/tickets", "cargo")
        self.project("ui/templates/funding", "cargo")
        self.project("ui/templates/help", "web")
        self.project("libraries/arbitrary", "cargo")
        self.assertEqual(self.resolve(), 0)
        self.assertEqual({str(p.relative_to(self.out)) for p in self.out.rglob("platform.lock")},
                         {"platform.lock", "ui/examples/tickets/platform.lock",
                          "ui/templates/funding/platform.lock"})
        self.assertFalse((nested/"platform.lock").exists())
        self.assertFalse(list(self.out.rglob("*.rlib")))
        deps["check_platform_output"](self.src, self.out, self.selection)
        (self.out/"ui/templates/funding/platform.lock").unlink()
        with self.assertRaisesRegex(ValueError, "Missing platform"):
            deps["check_platform_output"](self.src, self.out, self.selection)

    def test_switch_invalidates_receipt_and_preserves_app(self):
        for name in ("psinet.lock","tools/accounts.sh","tools/sdk-release.py","tools/app-deps.py","tools/check-rust-services.py","tools/app_package.py"):
            path = self.top/name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name)
        shutil.copyfile(self.selection, self.src/"platform.lock")
        recipe = pg["recipe"]
        with patch.dict(recipe.__globals__, ROOT=self.top):
            before = recipe()
            self.resolve()
            self.select(self.next)
            self.assertNotEqual(before, recipe())
        with self.assertRaisesRegex(ValueError, "Stale platform"):
            deps["check_platform_output"](self.src, self.out, self.selection)
        self.platform(self.next)
        shutil.rmtree(self.out)
        self.resolve()
        self.assertEqual(pg["read"](self.out/"platform.lock"), self.next)
        self.assertEqual(pg["read"](self.src/"platform.lock"), self.first)

    def test_incompatible_selection_and_embedded_library_refused(self):
        lock = self.src/"platform.lock"
        lock.write_text(json.dumps(dict(self.first, abi="f"*64)))
        with self.assertRaisesRegex(ValueError, "Incompatible platform"):
            self.resolve()
        self.assertFalse(self.out.exists())
        lock.unlink()
        (self.src/"libpsibase.rlib").write_bytes(b"local")
        with self.assertRaisesRegex(ValueError, "stay in the cache"):
            self.resolve()
        self.assertFalse(self.out.exists())

    def test_absent_cache_or_wrong_contents(self):
        self.select(self.next)
        with self.assertRaisesRegex(ValueError, "Missing platform"):
            self.resolve()
        folder = self.platform(self.next)
        (folder/"extra").write_text("extra")
        with self.assertRaisesRegex(ValueError, "Invalid platform folder"):
            self.resolve()
        (folder/"extra").unlink()
        (folder/"abi.json").unlink()
        (folder/"abi.json").symlink_to(self.selection)
        with self.assertRaisesRegex(ValueError, "Invalid platform folder"):
            self.resolve()
        self.assertFalse(self.out.exists())

    def starter(self):
        folder = self.project("ui/examples/example", "cargo")
        shutil.copyfile(self.selection, folder/"platform.lock")
        files, digest = deps["starter_snapshot"](folder)
        entry = dict(folder="example", files=files, source=dict(repository="example",
                     commit="1"*40, fingerprint=digest))
        index = folder.parent/"index.json"
        index.write_text(json.dumps([entry]))
        return folder, index

    def test_switch_reissues_an_offline_snapshot_without_the_old_commit(self):
        folder, index = self.starter()
        self.resolve()
        built = self.out/"ui/examples/index.json"
        self.assertEqual(index.read_bytes(), built.read_bytes())
        original = pg["read"](index)
        shutil.rmtree(self.out)
        self.platform(self.next)
        self.select(self.next)
        self.resolve()
        entry, = pg["read"](built)
        names, digest = deps["starter_snapshot"](built.parent/"example")
        self.assertEqual(entry["files"], names)
        self.assertEqual(entry["source"], {"fingerprint": digest})
        self.assertNotEqual(digest, original[0]["source"]["fingerprint"])
        self.assertEqual(pg["read"](index), original)
        self.assertEqual(pg["read"](folder/"platform.lock"), self.first)
        built.write_bytes(index.read_bytes())
        with self.assertRaisesRegex(ValueError, "Stale hosted catalog"):
            deps["check_platform_output"](self.src, self.out, self.selection)

    def test_corrupt_starter_is_not_recertified(self):
        folder, _ = self.starter()
        (folder/"new-file").write_text("not in catalog")
        self.platform(self.next)
        self.select(self.next)
        with self.assertRaisesRegex(ValueError, "Stale starter"):
            self.resolve()
        self.assertFalse(self.out.exists())

    def test_nested_only_installs_using_child_lock(self):
        self.project("", "web")
        self.starter()
        source = self.top/"providers"
        self.cache.rename(source)
        def install(cmd, **kwargs):
            self.assertEqual(cmd[1:3], ["platform", "install"])
            self.assertEqual(cmd[3].name, "example")
            self.assertEqual(pg["read"](cmd[3]/"platform.lock"), self.first)
            shutil.copytree(source, self.cache)
        with patch("subprocess.run", side_effect=install) as runner:
            self.resolve()
            self.assertEqual(runner.call_count, 1)
        self.assertFalse((self.out/"platform.lock").exists())

    def test_bad_lock_does_not_choose_a_path(self):
        self.select(dict(self.first, handle="../other"))
        with self.assertRaisesRegex(ValueError, "Invalid platform lock"):
            self.resolve()

    def test_web_only_uses_no_platform(self):
        self.project("", "web")
        shutil.rmtree(self.cache)
        self.resolve()
        self.assertFalse((self.out/"platform.lock").exists())


if __name__ == "__main__":
    unittest.main()
