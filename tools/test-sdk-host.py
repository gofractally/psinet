"""Check host selection, install, staging and refusal without downloading an SDK."""
from pathlib import Path
import os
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
        with self.assertRaises(SystemExit):
            entry("Linux", "aarch64")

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
            for reason, invalid in {
                "stale Linux release": text.replace(f"{version}-linux", f"{version}-stale-linux"),
                "stale unpack": text.replace(f'unpack = "sdk/psidk-{version}', 'unpack = "sdk/psidk-old', 1),
                "wrong host": text.replace('host = "linux-x86_64"', 'host = "any"'),
                "wrong pack host": text.replace('host = "any"', 'host = "macos-arm64"', 1),
                "stale pack": text.replace(packs, packs[:-1]+"-old/", 1),
                "missing pack": text.replace("[[file]]"+pack, ""),
                "duplicate pack": text+"\n[[file]]"+pack,
                "missing SDK": text.replace("[[file]]"+host, ""),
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
            # Log the sandbox argv. Only test fixture commands run under the stub.
            write_exe(tools/"bwrap", 'echo "$@" >> "$HOME/bwrap.log"\n' +
                      ('exit 37\n' if refuse else 'while [ "$1" != -- ];do shift;done\nshift\nexec "$@"\n'))
            (tools/"app-deps.py").write_text(
                'import shutil, sys\nshutil.copytree(sys.argv[1],sys.argv[sys.argv.index("--out")+1])\n')
            write_exe(top/"out/sdk"/module["SDK_TOOL"].parent.name/"psidk", """
case $1 in
    install) test "$2" = --offline && test "$6" = --dest; mkdir "$7"; cp "$0" "$7/psidk" ;;
    build) test "$5" = --sandbox && test "$6" = -j; mkdir "$4"; echo '{}' > "$4/psibase.json" ;;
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
                calls = (top/"bwrap.log").read_text().splitlines()
                self.assertEqual(len(calls), 1 if refuse else 3)
                for call in calls:
                    words = call.split(" -- ")[0]
                    # The network and every other namespace, and a session
                    # of its own (no keystrokes into the caller's terminal).
                    self.assertIn("--unshare-all", words)
                    self.assertIn("--new-session", words)
                    self.assertIn("--ro-bind / /", words)
                    # Where socket files live is empty inside. The order
                    # matters: the tree is put back after its parents are
                    # emptied, and the one writable folder after the tree.
                    emptied = [words.index(f"--tmpfs {path}")
                               for path in ("/tmp", "/run", "/var/tmp", str(top))]
                    tree = words.index(f"--ro-bind {top} {top}")
                    work = words.index(f"--bind {top}/out/sdk-work {top}/out/sdk-work")
                    self.assertLess(words.index("--ro-bind / /"), min(emptied))
                    self.assertLess(max(emptied), tree)
                    self.assertLess(tree, work)
                    self.assertEqual(words.count("--bind "), 1)
                    for name in ("SSH_AUTH_SOCK", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR"):
                        self.assertIn(f"--unsetenv {name}", words)
            else:
                self.assertFalse((top/"bwrap.log").exists())

    def test_linux_launcher(self):
        self.build("Linux", "x86_64")

    def test_linux_isolation_failure(self):
        self.build("Linux", "x86_64", refuse=True)

    @unittest.skipUnless(os.uname().sysname == "Darwin", "uses macOS sandbox-exec")
    def test_darwin_launcher(self):
        self.build("Darwin", "arm64")


if __name__ == "__main__":
    unittest.main()
