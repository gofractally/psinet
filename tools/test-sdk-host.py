"""Check host selection, install, staging and refusal without downloading an SDK."""
from pathlib import Path
import json
import os
import re
import runpy
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parent


def entry(system, machine, tools=TOOLS):
    with patch("os.uname", return_value=os.uname_result((system, "", "", "", machine))):
        return runpy.run_path(str(tools / "playground.py"))


def write_exe(path, body):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text("#!/bin/sh\nset -eu\n" + body)
    path.chmod(0o700)


class HostTest(unittest.TestCase):
    def test_selection(self):
        for system, machine, suffix in (("Darwin", "arm64", "macos-arm64"),
                                         ("Linux", "x86_64", "linux-x86_64")):
            module = entry(system, machine)
            expected = module["SDK_NAME"] + "-" + suffix
            self.assertEqual(module["SDK_TOOL"].parent.name, expected)
        # A machine kind that is known, and that the locked release names no
        # program for, is refused by name.
        with self.assertRaisesRegex(SystemExit, "no SDK for linux-arm64"):
            entry("Linux", "aarch64")
        with self.assertRaisesRegex(SystemExit, "No locked SDK for Linux riscv64"):
            entry("Linux", "riscv64")

    def test_reject_inconsistent_releases(self):
        read = runpy.run_path(str(TOOLS/"sdk-release.py"))["sdk_release"]
        current = TOOLS.parent/"psinet.lock"
        version = read(current)
        text = current.read_text()
        packs = f"psisdk-packs-{version}/"
        records = text.split("[[file]]")[1:]
        host = next(row for row in records if 'name = "psidk-' in row)
        pack = next(row for row in records if 'name = "psisdk-packs-' in row)
        with tempfile.TemporaryDirectory() as tmp:
            lock = Path(tmp)/"psinet.lock"
            # A release may name a program for one machine kind only. It is
            # then refused for the machine it does not name.
            lock.write_text(text.replace("[[file]]"+host, ""))
            self.assertEqual(read(lock), version)
            self.assertEqual(read(lock, "linux-x86_64"), version)
            with self.assertRaisesRegex(SystemExit, "no SDK for macos-arm64"):
                read(lock, "macos-arm64")
            for reason, invalid in {
                "stale Linux release": text.replace(f"{version}-linux", f"{version}-stale-linux"),
                "stale unpack": text.replace(f'unpack = "sdk/psidk-{version}', 'unpack = "sdk/psidk-old', 1),
                "wrong host": text.replace('host = "linux-x86_64"', 'host = "any"'),
                "wrong pack host": text.replace('host = "any"', 'host = "macos-arm64"', 1),
                "stale pack": text.replace(packs, packs[:-1]+"-old/", 1),
                "missing pack": text.replace("[[file]]"+pack, ""),
                "duplicate pack": text+"\n[[file]]"+pack,
                "no SDK": "".join("[[file]]"+row for row in records if 'name = "psidk-' not in row),
                "malformed table": "file = 1",
                "empty lock": "",
            }.items():
                with self.subTest(reason=reason):
                    lock.write_text(invalid)
                    with self.assertRaisesRegex(SystemExit, "psinet.lock"):
                        read(lock)

    def build(self, system, machine, refuse=False):
        with tempfile.TemporaryDirectory() as tmp:
            top = Path(tmp).resolve()
            tools = top / "tools"
            tools.mkdir()
            for tool in ("accounts.sh", "sdk-release.py", "playground.py", "app-deps.py", "app_package.py"):
                shutil.copy2(TOOLS/tool, tools)
            # Rename only the local archive and unpack paths. No SDK version
            # from either script or from the release URLs may override them.
            original = entry(system, machine)["SDK_NAME"].removeprefix("psidk-")
            version = original+"-test"
            (top/"psinet.lock").write_text("".join(
                line.replace(original, version) if line.startswith(("name =", "unpack =")) else line
                for line in (TOOLS.parent/"psinet.lock").read_text().splitlines(keepends=True)))
            module = entry(system, machine, tools)
            self.assertEqual(module["SDK_NAME"], "psidk-"+version)
            (top/"psibase.lock").write_text('[pin]\ncommit = "' + 'a'*40 + '"\n')
            (top/"platform.lock").write_text('{}')
            app = top/"apps/example"
            app.mkdir(parents=True)
            (app/"app.toml").write_text('account = "example"\n')
            env = dict(HOME=str(top), PATH=f"{tools}:{os.environ['PATH']}",
                       GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull)
            def git(*args):
                return subprocess.check_output(["git", *args], cwd=app, env=env, text=True).strip()
            git("init", "-q")
            git("add", "app.toml")
            git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                "commit", "-qm", "example")
            (top/"formula.toml").write_text(
                '[[account]]\naccount = "example"\nsource = "apps/example"\npin = "' + git("rev-parse", "HEAD") + '"\n')
            sdk = module["SDK_NAME"]
            (top/"out/fetched"/sdk.replace("psidk-", "psisdk-packs-")).mkdir(parents=True)
            write_exe(tools/"uname", f'case $1 in -s) echo {system};; -m) echo {machine};; esac\n')
            # Log the closed run's argv in the place of tools/closed-linux.py
            # (Landlock and seccomp are Linux's). Only test fixture commands
            # run under the stub.
            (tools/"closed-linux.py").write_text(
                'import os, sys\n'
                'with open(os.path.join(os.environ["HOME"], "closed.log"), "a") as log:\n'
                '    log.write("\\t".join(sys.argv[1:]) + "\\n")\n' +
                ('sys.exit(37)\n' if refuse else
                 'at = sys.argv.index("--")\nos.execvp(sys.argv[at+1], sys.argv[at+1:])\n'))
            (tools/"app-deps.py").write_text(
                'import shutil, sys\nshutil.copytree(sys.argv[1],sys.argv[sys.argv.index("--out")+1])\n')
            write_exe(top/"out/sdk"/module["SDK_TOOL"].parent.name/"psidk", """
case $1 in
    install) test "$2" = --offline && test "$6" = --dest; mkdir "$7"; cp "$0" "$7/psidk" ;;
    build) test "$5" = --sandbox && test "$6" = -j; mkdir -p "$4"; echo '{}' > "$4/psibase.json" ;;
    *) exit 1 ;;
esac
""")
            if not refuse:
                subprocess.run(["sh", "tools/accounts.sh", "--install-sdk"], cwd=top, env=env,
                               capture_output=True, text=True, check=True)
                self.assertTrue((top/"out/sdk-work"/sdk/"sdk/psidk").is_file())
            outcome = subprocess.run(["sh", "tools/accounts.sh", "example"], cwd=top, env=env,
                                     capture_output=True, text=True)
            self.assertEqual(outcome.returncode == 0, not refuse, outcome.stdout + outcome.stderr)
            self.assertEqual((top/"out/accounts/example/psibase.json").is_file(), not refuse)
            if not refuse:
                # Even a cached install must be rejected for a mixed release.
                lock = top/"psinet.lock"
                lock.write_text(lock.read_text().replace(f"{version}-linux", f"{version}-stale-linux"))
                stale = subprocess.run(["sh", "tools/accounts.sh", "example"], cwd=top, env=env,
                                       capture_output=True, text=True)
                self.assertNotEqual(stale.returncode, 0)
                self.assertIn("same release", stale.stderr)
                with self.assertRaisesRegex(SystemExit, "same release"):
                    entry(system, machine, tools)
            if system == "Linux":
                calls = [line.split("\t") for line in (top/"closed.log").read_text().splitlines()]
                self.assertEqual(len(calls), 1 if refuse else 3)
                for call in calls:
                    # tools/closed-linux.py <always writable> <the folder made> -- <program...>:
                    # out/sdk-work/, and one more folder under out/ that is
                    # there before the program runs.
                    self.assertEqual(call[0], f"{top}/out/sdk-work")
                    self.assertTrue(call[1].startswith(f"{top}/out/"), call[1])
                    self.assertEqual(call[2], "--")
                if not refuse:
                    self.assertEqual([Path(call[3]).name for call in calls], ["psidk", "python3", "psidk"])
                    # The build writes the account's folder under its unfinished name.
                    self.assertEqual(calls[2][1], f"{top}/out/accounts/example.part")
            else:
                self.assertFalse((top/"closed.log").exists())

    def test_guest_inputs(self):
        module = entry("Darwin", "arm64")
        # The list is the recipe's own: what prepare-guest.mjs reads of Psibase.
        text = (TOOLS/"platform/tools/prepare-guest.mjs").read_text()
        roots = json.loads(re.search(r"const roots = (\[[^\]]+\]);", text)[1])
        self.assertIn('...roots, "rust/Cargo.toml", "rust/Cargo.lock")', text)
        self.assertEqual(list(module["GUEST_INPUTS"]), roots + ["rust/Cargo.toml", "rust/Cargo.lock"])
        # A commit that leaves them alone has the same ids. One that
        # changes a file of the guest does not.
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp).resolve()/"psibase"
            for path in module["GUEST_INPUTS"]:
                file = repo/path if path.endswith((".toml", ".lock")) else repo/path/"src/lib.rs"
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text(path + "\n")
            env = dict(HOME=tmp, PATH=os.environ["PATH"], GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull)
            def git(*args):
                return subprocess.check_output(
                    ["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid", *args],
                    cwd=repo, env=env, text=True).strip()
            def commit(path, text):
                (repo/path).parent.mkdir(parents=True, exist_ok=True)
                (repo/path).write_text(text)
                git("add", "-A")
                git("commit", "-qm", path)
                return git("rev-parse", "HEAD")
            git("init", "-q")
            first = commit("doc/a.md", "a\n")
            elsewhere = commit("packages/user/Tokens/src/lib.rs", "b\n")
            guest = commit("rust/psibase/src/lib.rs", "c\n")
            inputs = module["guest_inputs"]
            with patch.dict(inputs.__globals__, ROOT=repo.parent):
                self.assertEqual(inputs(first), inputs(elsewhere))
                self.assertNotEqual(inputs(first), inputs(guest))

    def test_linux_launcher(self):
        self.build("Linux", "x86_64")

    def test_linux_isolation_failure(self):
        self.build("Linux", "x86_64", refuse=True)

    @unittest.skipUnless(os.uname().sysname == "Darwin", "uses macOS sandbox-exec")
    def test_darwin_launcher(self):
        self.build("Darwin", "arm64")


if __name__ == "__main__":
    unittest.main()
