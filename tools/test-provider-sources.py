"""Offline tests of mirror selection, restored sources and real query schemas."""
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

pg = runpy.run_path(str(Path(__file__).with_name("playground.py")))
deps = pg["deps"]


class Providers(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.app = dict(account="example", source="apps/example")
        self.src = self.root/self.app["source"]
        self.src.mkdir(parents=True)
        (self.src/"tests").mkdir()
        (self.src/"app.toml").write_text('account = "example"')
        (self.src/"tests/suite.json").write_text("{}")
        self.repo = self.root/"apps/example-provider"
        self.links = {"apps/example-provider": "b"*40}
        self.cache = self.root/"cache"

    def pin(self, rev, src=None):
        self.cid = "bafybei"+"a"*52
        hint = f"https://github.com/gofractally/example-provider/tree/{rev}/deps/my-provider"
        pin = dict(handle=self.cid, revision=rev, locations=[hint])
        root = src or self.src
        root.mkdir(exist_ok=True, parents=True)
        (root/"dependencies.lock").write_text(json.dumps(
            dict(packages={"deps/my-provider": pin})))

    def missing(self):
        return deps["missing"](self.root, [self.src], self.cache, self.links)

    def test_local_provider_outside_checkout(self):
        self.repo.mkdir()
        def git(*args):
            return subprocess.check_output(["git", "-C", self.repo, *args],
                                           env=deps["git_env"](), text=True).strip()
        git("init", "-q")
        path = self.repo/"deps/my-provider/source"
        path.parent.mkdir(parents=True)
        path.write_text("committed")
        git("add", "deps")
        git("-c", "user.name=Example", "-c", "user.email=example@example.invalid",
            "-c", "commit.gpgsign=false", "commit", "-qm", "provider")
        rev = git("rev-parse", "HEAD")
        git("tag", "export", rev)
        path.write_text("different")
        git("-c", "user.name=Example", "-c", "user.email=example@example.invalid",
            "-c", "commit.gpgsign=false", "commit", "-qam", "updated")
        self.pin(rev)
        self.assertEqual(self.missing(), [])
        deps["checkout"](self.root, "deps/my-provider",
                         deps["packages"](self.src)["deps/my-provider"], self.root/"read")
        self.assertEqual((self.root/"read/source").read_text(), "committed")

    def test_only_declared_sources_and_active_locks(self):
        self.pin("c"*40, self.src/"providers")
        self.pin("d"*40, self.src/"libraries/untrusted")
        self.assertEqual(self.missing(), [(self.repo, "c"*40)])
        self.links.clear()
        with self.assertRaisesRegex(ValueError, "No pinned source"):
            self.missing()
        (self.cache/self.cid).mkdir(parents=True)
        self.assertEqual(self.missing(), [])

    def test_online_planner_only_requests_exact_revision(self):
        revision = "c"*40
        self.pin(revision)
        prepare = pg["prepare_providers"]
        run = Mock()
        with patch.dict(prepare.__globals__, ROOT=self.root, SDK=self.root/"kit/sdk/psidk",
                        run=run, git=Mock(return_value="b"*40)), \
             patch.dict(deps, available=Mock(side_effect=[False, True])):
            prepare([self.app], self.links)
        init, fetch, retain = [c.args for c in run.call_args_list]
        self.assertEqual(init[-2:], ("--", "apps/example-provider"))
        self.assertEqual(fetch[-2:], ("origin", revision))
        self.assertIn("--no-tags", fetch)
        self.assertIn("--no-recurse-submodules", fetch)
        self.assertEqual(retain[-1], revision)

    def test_query_schema_must_match_file(self):
        archive = self.root/"providers.psi"
        selected = {"provider+1"}
        with ZipFile(archive, "w") as z:
            z.writestr("service/provider/1.json", '{"schema":{"service":"provider+1"}}')
            z.writestr("service/provider/2.json", '{"schema":{"service":"other"}}')
        with ZipFile(archive) as z:
            pg["collect_schemas"](self.root, z, selected)
            self.assertEqual(pg["read"](self.root/"provider+1.json"), {"service":"provider+1"})
            with self.assertRaisesRegex(SystemExit, "wrong schema"):
                pg["collect_schemas"](self.root, z, {"provider+2"})
        with self.assertRaisesRegex(SystemExit, "conflicting schemas"):
            pg["put_schema"](self.root, "provider+1", {"service": "provider+1", "actions": {}})

    def test_assembled_chain_cannot_fall_back_to_build_schema(self):
        out = self.root/"out"
        base = out/"set/share/psibase/packages"
        base.mkdir(parents=True)
        (base/"index.json").write_text(json.dumps([
            {"name":"ProdDefault", "depends":[], "file":"set.psi"}]))
        with ZipFile(base/"set.psi", "w") as z:
            z.writestr("service/example.json", '{"schema":{"service":"example"}}')
        (self.src/"dependencies.lock").write_text('{"interfaces":{"example+1":{}}}')
        build = out/"accounts/example"
        shutil.copytree(self.src, build/"source")
        (build/"psibase.json").write_text('{"code":{"example.wasm":"+1"}}')
        (build/"example.schema.json").write_text('{"service":"example+1"}')
        validate = pg["validate"]
        with patch.dict(validate.__globals__, OUT=out, check_files=Mock(return_value=1),
                        resolved_source=Mock(return_value=build/"source"), artifacts=Mock(return_value=[])):
            with self.assertRaisesRegex(SystemExit, "missing deployed schemas.*example[+]1"):
                validate([dict(self.app, pin="f"*40)], "pin", {}, assembled=True)

    def test_suite_requires_restored_project(self):
        self.pin("d"*40)
        final = self.root/"out/accounts/example/source"
        shutil.copytree(self.src, final)
        suite = pg["suite"]
        run = Mock(return_value=Mock(stdout='{"total":1,"passed":1,"failed":0,"skipped":0}'))
        with patch.dict(suite.__globals__, ROOT=self.root, OUT=self.root/"out", run=run):
            (final/"deps/my-provider").mkdir(parents=True)
            with self.assertRaisesRegex(SystemExit, "embedded deps"):
                suite(self.app)
            shutil.rmtree(final/"deps")
            suite(self.app)
            self.assertEqual(run.call_args.args[2], final)
            (final/"dependencies.lock").write_text("{}")
            with self.assertRaisesRegex(SystemExit, "stale source"):
                suite(self.app)


if __name__ == "__main__":
    unittest.main()
