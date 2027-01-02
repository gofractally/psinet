"""Exercise a cached offline download and the documented build prerequisites."""
from hashlib import sha256
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

TOOLS = Path(__file__).resolve().parent
configure = runpy.run_path(str(TOOLS/"playground.py"))["build_toolchain"]


def script(file, body):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text("#!/bin/sh\n" + body + "\n")
    file.chmod(0o755)


class LockedHost(unittest.TestCase):
    def test_cached_download_and_executable(self):
        with tempfile.TemporaryDirectory() as tmp:
            top = Path(tmp)
            tools = top/"tools"
            tools.mkdir()
            shutil.copyfile(TOOLS/"fetch.sh", tools/"fetch.sh")
            script(tools/"curl", "exit 42")
            binary = top/"psidk"
            script(binary, "exit 33")
            name = "psidk-1.2.3-test"
            archive = top/"out/fetched"/(name+".tar.gz")
            archive.parent.mkdir(parents=True)
            with tarfile.open(archive, "w:gz") as tar:
                tar.add(binary, arcname="psidk")
            data = archive.read_bytes()
            lock = top/"psinet.lock"
            lock.write_text(f'''[[file]]
name = "{archive.name}"
url = "https://example.invalid/"
sha256 = "{sha256(data).hexdigest()}"
bytes = {len(data)}
host = "any"
unpack = "sdk/{name}"
''')
            installed = top/"out/sdk"/name/"psidk"

            def fetch(error=None):
                result = subprocess.run(["sh", tools/"fetch.sh"], cwd=top,
                                        env=dict(os.environ, PATH=str(tools)+os.pathsep+os.environ["PATH"]),
                                        capture_output=True, text=True)
                if error:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(error, result.stderr)
                else:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(installed.read_bytes(), binary.read_bytes())

            fetch()
            fetch()
            archive.write_bytes(data[:-1])
            fetch("bytes")
            archive.write_bytes(data[:-1]+bytes([data[-1] ^ 1]))
            fetch("sha256")
            archive.write_bytes(data)
            script(installed, "exit 0")
            fetch("cached executable")
            installed.unlink()
            installed.symlink_to(binary)
            fetch("cached executable")

    def test_unpacked_tree_that_lost_a_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            top = Path(tmp)
            tools = top/"tools"
            tools.mkdir()
            shutil.copyfile(TOOLS/"fetch.sh", tools/"fetch.sh")
            script(tools/"curl", "exit 42")
            source = top/"source"
            (source/"include/c++/v1").mkdir(parents=True)
            (source/"lib").mkdir()
            (source/"lib/one.a").write_text("one")
            (source/"lib/two words.a").write_text("two")
            archive = top/"out/fetched/compiler-test.tar.gz"
            archive.parent.mkdir(parents=True)
            with tarfile.open(archive, "w:gz") as tar:
                tar.add(source, arcname="compiler")
            data = archive.read_bytes()
            (top/"psinet.lock").write_text(f'''[[file]]
name = "{archive.name}"
url = "https://example.invalid/"
sha256 = "{sha256(data).hexdigest()}"
bytes = {len(data)}
host = "any"
unpack = "toolchains/test"
''')
            into = top/"out/toolchains/test/compiler"

            def fetch():
                return subprocess.run(["sh", tools/"fetch.sh"], cwd=top,
                                      env=dict(os.environ, PATH=str(tools)+os.pathsep+os.environ["PATH"]),
                                      capture_output=True, text=True)

            for _ in range(2):
                result = fetch()
                self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("unpacked already", result.stdout)
            (into/"include/c++/v1").rmdir()
            (into/"include/c++").rmdir()
            result = fetch()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("no longer holds 2 of the paths", result.stderr)
            self.assertIn("the first: compiler/include/c++", result.stderr)
            self.assertIn("Remove out/toolchains/test", result.stderr)
            (into/"include/c++/v1").mkdir(parents=True)
            self.assertEqual(fetch().returncode, 0)
            (into/"lib/two words.a").unlink()
            result = fetch()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("no longer holds 1 of the paths", result.stderr)
            self.assertIn("the first: compiler/lib/two words.a", result.stderr)

    @patch("sys.platform", "darwin")
    def test_locked_wasi_and_node_discovery(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"HOME":tmp}):
            root = Path(tmp)
            os.environ.pop("WASI_SDK_PREFIX", None)
            os.environ["PATH"] = str(root/"bin")
            script(root/"bin/brew", 'echo "$HOME"')
            script(root/"bin/node", "echo v25.9.0")
            script(root/"opt/node@22/bin/node", "echo v22.2.0")
            script(root/"wasi-sdk/bin/clang", "exit 33")
            (root/"psinet.lock").write_text('''[[file]]
name = "wasi-sdk-29.0-test.tar.gz"
host = "fixture"
unpack = "sdk/fixture"
''')
            prefix = root/"out/sdk/fixture/wasi-sdk-29.0-test"
            with patch.dict(configure.__globals__, ROOT=root, OUT=root/"out", sdk_host=lambda: "fixture"):
                with self.assertRaisesRegex(SystemExit, "missing WASI compiler"):
                    configure()
                script(prefix/"bin/clang", "exit 0")
                configure()
                self.assertEqual(os.environ["WASI_SDK_PREFIX"], str(prefix))
                self.assertEqual(shutil.which("node"), str(root/"opt/node@22/bin/node"))
                os.environ["WASI_SDK_PREFIX"] = "/unrelated"
                script(root/"opt/node@24/bin/node", "echo v24.2.0")
                configure()
                self.assertEqual(os.environ["WASI_SDK_PREFIX"], str(prefix))
                self.assertEqual(shutil.which("node"), str(root/"opt/node@22/bin/node"))


if __name__ == "__main__":
    unittest.main()
