"""Offline tests for Playground's platform bootstrap. No network, compiler or host cache."""
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

pg = runpy.run_path(str(Path(__file__).with_name("playground.py")))


class Bootstrap(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.out = self.root/"out"
        self.cache = self.out/"sdk-work/dependency-cache"
        self.sdk = self.out/"sdk-work/preview/sdk/psidk"
        self.tool = self.out/"sdk/psidk"
        self.tool.parent.mkdir(parents=True)
        self.tool.write_bytes(b"tool")
        self.pin = "a"*40
        self.lock = dict(format=1, handle="bafybei"+"b"*52, abi="c"*64)
        self.built = self.lock.copy()
        (self.root/"platform.lock").write_text(json.dumps(self.lock))
        (self.root/"psibase").mkdir()
        self.builder = self.root/"tools/platform/build.mjs"
        self.builder.parent.mkdir(parents=True)
        self.builder.touch()
        self.calls = []
        self.prepare = pg["prepare_platform"]
        for ctx in (patch.dict(self.prepare.__globals__, ROOT=self.root, OUT=self.out,
                               SDK=self.sdk, SDK_TOOL=self.tool, run=self.run_command),
                    patch.dict(os.environ, PSIDK_DEPENDENCY_CACHE=str(self.cache))):
            ctx.start()
            self.addCleanup(ctx.stop)

    def populate(self, directory):
        # Exercise the real structural checks. The SDK owns the binary hash and ABI checks.
        folder = directory/self.lock["handle"]
        folder.mkdir(parents=True)
        for name in ("abi.json", "libpsibase-0123456789abcdef.rlib", "libpsio-0123456789abcdef.rlib",
                     "psio_macros-0123456789abcdef.wasm"):
            (folder/name).write_bytes(b"fixture")
        return folder

    def run_command(self, *cmd, **kw):
        self.calls.append(cmd)
        if cmd == ("sh", "tools/accounts.sh", "--install-sdk"):
            self.sdk.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.tool, self.sdk)
        elif cmd == ("sh", "tools/build.sh", "page-sources"):
            pass
        elif cmd[0] == "node":
            # The builder is given the pin itself, and is the one that holds
            # what it makes to platform.lock: it fails where they differ.
            self.assertEqual(cmd[1:8] + cmd[9:], (
                "--stack-size=12288", self.builder, self.sdk.parent, self.root/"psibase", self.pin,
                self.out/"src"/self.pin/"external/psio", self.out/"fetched/crates",
                "--expect", self.root/"platform.lock"))
            if self.built != self.lock:
                raise subprocess.CalledProcessError(1, cmd)
            self.populate(cmd[8])
            (cmd[8]/"platform.lock").write_text(json.dumps(self.built))
        elif cmd[:3] == (self.sdk, "platform", "install"):
            self.assertEqual(cmd[3:5], (self.root, "--source"))
            self.assertNotEqual(cmd[-1], self.cache)
            self.assertFalse(pg["deps"]["platform_location"](self.lock, self.cache, cmd[-1]))
            shutil.copytree(cmd[-1]/self.lock["handle"], self.cache/"platforms-v1"/self.lock["handle"])
        elif cmd == (self.sdk, "platform", "check", self.root):
            self.assertTrue(pg["deps"]["platform_location"](self.lock, self.cache, self.root))
        else:
            self.assertEqual(cmd, (self.sdk, "doctor"))
        return subprocess.CompletedProcess(cmd, 0)

    def test_cold_build_then_cached_check(self):
        self.prepare(self.lock, self.pin, self.cache, None)
        self.assertEqual(self.calls[0:3], [("sh", "tools/accounts.sh", "--install-sdk"), (self.sdk, "doctor"),
                                           ("sh", "tools/build.sh", "page-sources")])
        self.assertEqual(self.calls[3][0], "node")
        self.assertEqual(self.calls[4], (self.sdk, "platform", "install", self.root, "--source", self.calls[3][8]))
        self.assertEqual(self.calls[5:], [(self.sdk, "platform", "check", self.root)])
        self.calls.clear()
        self.prepare(self.lock, self.pin, self.cache, None)
        self.assertEqual(self.calls[-1], (self.sdk, "platform", "check", self.root))
        self.assertFalse(any(c[0] == "node" or c[1:3] == ("platform", "install") for c in self.calls))

    def test_explicit_platform_skips_compile(self):
        source = self.root/"source"
        self.populate(source)
        self.prepare(self.lock, self.pin, self.cache, source)
        self.assertEqual(self.calls[-2:], [(self.sdk, "platform", "install", self.root, "--source", source),
                                           (self.sdk, "platform", "check", self.root)])
        self.assertFalse(any(c[0] == "node" for c in self.calls))

    def refuse(self, source=None):
        with self.assertRaises((SystemExit, ValueError)):
            self.prepare(self.lock, self.pin, self.cache, source)
        self.assertFalse(any(c[0] == "node" or c[1:3] == ("platform", "install") for c in self.calls))

    def test_missing_explicit_source_has_no_fallback(self):
        self.refuse(self.root/"absent")

    def test_damaged_cache_is_not_replaced(self):
        folder = self.populate(self.cache/"platforms-v1")
        (folder/"abi.json").unlink()
        self.refuse()
        self.assertFalse((folder/"abi.json").exists())

    def test_a_file_that_is_no_library_of_psibase_is_refused(self):
        folder = self.populate(self.cache/"platforms-v1")
        (folder/"libserde-0123456789abcdef.rlib").write_bytes(b"fixture")
        self.refuse()

    def test_a_platform_that_is_not_the_one_named_is_not_installed(self):
        self.built["abi"] = "0"*64
        with self.assertRaises(subprocess.CalledProcessError):
            self.prepare(self.lock, self.pin, self.cache, None)
        self.assertEqual(self.calls[-1][0], "node")
        self.assertFalse(self.calls[-1][8].exists())
        self.assertFalse((self.cache/"platforms-v1").exists())

    def sources(self, **changed):
        # The record a platform carries, and the ids git gives for the pin.
        recipe = self.root/"tools/platform/recipe.json"
        recipe.write_text("{}")
        fix = self.root/"tools/platform/plugin-host.patch"
        fix.write_text("patch")
        item = lambda path: dict(path=path, sha256=pg["digest"]((self.root/path).read_bytes()))
        record = dict(source=dict(psibase=dict(trees={"rust/psibase": "1"*40, "rust/psibase_names": "2"*40}),
                                  psio=dict(trees={"rust/psio": "3"*40})),
                      recipe=dict(file=item("tools/platform/recipe.json"),
                                  patches=[item("tools/platform/plugin-host.patch")]))
        folder = self.populate(self.cache/"platforms-v1")
        (folder/"abi.json").write_text(json.dumps(dict(compatibility=record)))
        ids = {(str(self.root/"psibase"), self.pin+":rust/psibase"): "1"*40,
               (str(self.root/"psibase"), self.pin+":rust/psibase_names"): "2"*40,
               (str(self.out/"src"/self.pin/"external/psio"), "HEAD:rust/psio"): "3"*40}
        ids.update(changed.get("ids", {}))
        check = pg["check_platform_sources"]
        ctx = patch.dict(check.__globals__, ROOT=self.root, OUT=self.out,
                         git=lambda *args: ids[(str(args[1]), args[-1])])
        ctx.start()
        self.addCleanup(ctx.stop)
        return check, recipe, fix

    def test_an_installed_platform_is_held_to_the_pin_and_the_recipe(self):
        check, recipe, fix = self.sources()
        check(self.lock, self.pin, self.cache)
        recipe.write_text('{"changed": true}')
        with self.assertRaisesRegex(SystemExit, "another tools/platform/recipe.json"):
            check(self.lock, self.pin, self.cache)
        recipe.write_text("{}")
        fix.write_text("another patch")
        with self.assertRaisesRegex(SystemExit, "another tools/platform/plugin-host.patch"):
            check(self.lock, self.pin, self.cache)

    def test_a_platform_of_another_commits_sources_is_refused(self):
        check, _, _ = self.sources(ids={(str(self.root/"psibase"), self.pin+":rust/psibase_names"): "9"*40})
        with self.assertRaisesRegex(SystemExit, "another psibase rust/psibase_names"):
            check(self.lock, self.pin, self.cache)

    def test_a_platform_of_another_psio_is_refused(self):
        check, _, _ = self.sources(ids={(str(self.out/"src"/self.pin/"external/psio"), "HEAD:rust/psio"): "9"*40})
        with self.assertRaisesRegex(SystemExit, "another psio rust/psio"):
            check(self.lock, self.pin, self.cache)


if __name__ == "__main__":
    unittest.main()
