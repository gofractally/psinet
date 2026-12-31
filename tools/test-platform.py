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
        # The installed SDK, as far as the selector reads it: its program's
        # place and the lock of each profile.
        self.kit = self.top/"kit"
        self.sdk = {}
        for profile, place in (("cargo", "ide/sdk/cargo.lock"), ("web", "ide/sdk/web.lock"),
                               ("units", "profiles/"+"c"*64+"/ide/units/network/sdk/units.lock")):
            lock = self.kit/place
            lock.parent.mkdir(parents=True, exist_ok=True)
            lock.write_text(json.dumps(dict(format=2, profile="pside-"+profile, sdk=profile[0]*64)))
            self.sdk["pside-"+profile] = lock.read_bytes()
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
        for name in ("abi.json", "libpsibase-0123456789abcdef.rlib", "libpsibase_service-0123456789abcdef.rlib",
                     "psibase_macros_derive-0123456789abcdef.wasm"):
            (folder/name).write_bytes(b"fixture")
        return folder

    def select(self, pin):
        self.selection.write_text(json.dumps(pin))

    def resolve(self):
        return deps["resolve"](self.top, self.src, self.top/"providers",
                               self.out, self.kit/"psidk", self.selection)

    def check(self):
        deps["check_platform_output"](self.src, self.out, self.selection, self.sdk)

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
        self.check()
        # Each project is given the installed SDK's lock of its profile,
        # whether or not it links a platform.
        self.assertEqual((self.out/"pside.lock").read_bytes(), self.sdk["pside-units"])
        self.assertEqual((self.out/"ui/examples/tickets/pside.lock").read_bytes(), self.sdk["pside-cargo"])
        self.assertEqual((self.out/"ui/templates/help/pside.lock").read_bytes(), self.sdk["pside-web"])
        self.assertEqual(json.loads((self.src/"pside.lock").read_text()), dict(profile="pside-units"))
        self.assertEqual(json.loads((self.src/"ui/templates/help/pside.lock").read_text()), dict(profile="pside-web"))
        (self.out/"pside.lock").write_text(json.dumps(dict(profile="pside-units")))
        with self.assertRaisesRegex(ValueError, "Stale SDK lock"):
            self.check()
        (self.out/"pside.lock").write_bytes(self.sdk["pside-units"])
        (self.out/"ui/templates/funding/platform.lock").unlink()
        with self.assertRaisesRegex(ValueError, "Missing platform"):
            self.check()

    def test_switch_invalidates_receipt_and_preserves_app(self):
        for name in ("psinet.lock","tester.lock","tools/accounts.sh","tools/sdk-release.py","tools/app-deps.py","tools/tester.py",
                     "tools/check-rust-services.py","tools/app_package.py"):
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
            self.check()
        self.platform(self.next)
        shutil.rmtree(self.out)
        self.resolve()
        self.assertEqual(pg["read"](self.out/"platform.lock"), self.next)
        self.assertEqual(pg["read"](self.src/"platform.lock"), self.first)

    def test_incompatible_selection_and_embedded_library_refused(self):
        # An app's own lock may name another platform and another compiler
        # ABI: the network's selection replaces it in the copy. A lock that
        # is no lock is still refused.
        lock = self.src/"platform.lock"
        lock.write_text(json.dumps(dict(self.first, abi="f"*64)))
        self.resolve()
        self.assertEqual(pg["read"](self.out/"platform.lock"), self.first)
        self.assertEqual(pg["read"](lock)["abi"], "f"*64)
        shutil.rmtree(self.out)
        lock.write_text(json.dumps(dict(self.first, abi="not an abi")))
        with self.assertRaisesRegex(ValueError, "Invalid platform lock"):
            self.resolve()
        self.assertFalse(self.out.exists())
        lock.unlink()
        for name in ("libpsibase.rlib", "libpsio-0123456789abcdef.rlib", "psio_macros-0123456789abcdef.wasm"):
            (self.src/name).write_bytes(b"local")
            with self.assertRaisesRegex(ValueError, "stay in the cache"):
                self.resolve()
            self.assertFalse(self.out.exists())
            (self.src/name).unlink()
        # A workspace's bookkeeping crate is no library of Psibase.
        self.assertFalse(deps["platform_library"]("libpsibase_rust_workspace_hack-0123456789abcdef.rlib"))
        self.assertFalse(deps["platform_library"]("libserde-0123456789abcdef.rlib"))
        self.assertTrue(deps["platform_library"]("libevent_wire-0123456789abcdef.rlib"))
        self.assertFalse(deps["platform_library"]("libevent_wire_more-0123456789abcdef.rlib"))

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

    def starter(self, pinned=True):
        # A starter that names Psinet's platform and, unless told otherwise,
        # the installed SDK: nothing of it is then replaced.
        folder = self.project("ui/examples/example", "cargo")
        shutil.copyfile(self.selection, folder/"platform.lock")
        if pinned:
            (folder/"pside.lock").write_bytes(self.sdk["pside-cargo"])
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
            self.check()

    def test_a_starter_of_another_sdk_is_reissued_for_the_installed_one(self):
        folder, index = self.starter(pinned=False)
        original = pg["read"](index)
        self.resolve()
        built = self.out/"ui/examples/index.json"
        entry, = pg["read"](built)
        names, digest = deps["starter_snapshot"](built.parent/"example")
        self.assertEqual(entry["files"], names)
        self.assertEqual(entry["source"], {"fingerprint": digest})
        self.assertNotEqual(digest, original[0]["source"]["fingerprint"])
        self.assertEqual((built.parent/"example/pside.lock").read_bytes(), self.sdk["pside-cargo"])
        self.assertEqual(pg["read"](index), original)
        self.assertEqual(pg["read"](folder/"pside.lock"), dict(profile="pside-cargo"))
        self.check()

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
        self.assertEqual((self.out/"pside.lock").read_bytes(), self.sdk["pside-web"])
        self.check()
        (self.out/"pside.lock").write_text(json.dumps(dict(profile="pside-web")))
        with self.assertRaisesRegex(ValueError, "Stale SDK lock"):
            self.check()

    def test_a_profile_the_sdk_does_not_have_is_refused(self):
        self.project("", "other")
        with self.assertRaisesRegex(ValueError, "The installed SDK has no profile pside-other"):
            self.resolve()
        self.assertFalse(self.out.exists())


if __name__ == "__main__":
    unittest.main()
