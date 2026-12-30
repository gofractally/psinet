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
        self.profiles = self.root/"tools/platform/profiles"
        self.profiles.mkdir(parents=True)
        (self.profiles.parent/"build.mjs").touch()
        self.recipe("other", self.pin, "bafybei"+"d"*52)
        self.recipe("selected", self.pin)
        self.calls = []
        self.prepare = pg["prepare_platform"]
        for ctx in (patch.dict(self.prepare.__globals__, ROOT=self.root, OUT=self.out,
                               SDK=self.sdk, SDK_TOOL=self.tool, run=self.run_command),
                    patch.dict(os.environ, PSIDK_DEPENDENCY_CACHE=str(self.cache))):
            ctx.start()
            self.addCleanup(ctx.stop)

    def recipe(self, name, pin, handle=None):
        (self.profiles/(name+".json")).write_text(json.dumps(dict(psibase=pin, handle=handle or self.lock["handle"])))

    def populate(self, directory):
        # Exercise the real structural checks. The SDK owns the binary hash and ABI checks.
        folder = directory/self.lock["handle"]
        folder.mkdir(parents=True)
        for name in pg["deps"]["PLATFORM_LIBS"] | {"abi.json"}:
            (folder/name).write_bytes(b"fixture")
        return folder

    def run_command(self, *cmd, **kw):
        self.calls.append(cmd)
        if cmd == ("sh", "tools/accounts.sh", "--install-sdk"):
            self.sdk.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.tool, self.sdk)
        elif cmd[0] == "node":
            self.assertEqual(cmd[1:-1], ("--stack-size=12288", self.profiles.parent/"build.mjs",
                                        self.sdk.parent, self.root/"psibase", "selected"))
            self.populate(cmd[-1])
            (cmd[-1]/"platform.lock").write_text(json.dumps(self.built))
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
        self.assertEqual(self.calls[0:2], [("sh", "tools/accounts.sh", "--install-sdk"), (self.sdk, "doctor")])
        self.assertEqual(self.calls[2][0], "node")
        self.assertEqual(self.calls[3], (self.sdk, "platform", "install", self.root, "--source", self.calls[2][-1]))
        self.assertEqual(self.calls[4:], [(self.sdk, "platform", "check", self.root)])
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

    def test_different_psibase_commit_is_not_used(self):
        # psibase/ here is no repository: the recipe's commit cannot be compared.
        self.recipe("selected", "0"*40)
        self.refuse()

    def guest(self, at_recipe, at_pin):
        ids = {"0"*40: at_recipe, self.pin: at_pin}
        ctx = patch.dict(self.prepare.__globals__, guest_inputs=lambda commit: ids[commit])
        ctx.start()
        self.addCleanup(ctx.stop)

    def test_later_pin_with_the_same_guest_keeps_the_recipe(self):
        # The recipe was reviewed at an earlier commit, and everything it
        # reads of Psibase is the same git object at the pin.
        self.recipe("selected", "0"*40)
        self.guest(["1"*40]*6, ["1"*40]*6)
        self.prepare(self.lock, self.pin, self.cache, None)
        self.assertEqual(self.calls[2][0], "node")
        self.assertEqual(self.calls[-1], (self.sdk, "platform", "check", self.root))

    def test_later_pin_with_another_guest_is_refused(self):
        self.recipe("selected", "0"*40)
        self.guest(["1"*40]*6, ["1"*40]*5 + ["2"*40])
        self.refuse()

    def test_ambiguous_recipe_is_not_selected(self):
        self.recipe("duplicate", self.pin)
        self.refuse()

    def test_wrong_output_abi_is_not_installed(self):
        self.built["abi"] = "0"*64
        with self.assertRaisesRegex(SystemExit, "differs from platform.lock"):
            self.prepare(self.lock, self.pin, self.cache, None)
        self.assertEqual(self.calls[-1][0], "node")
        self.assertFalse(self.calls[-1][-1].exists())


if __name__ == "__main__":
    unittest.main()
