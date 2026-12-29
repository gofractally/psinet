"""Offline page preparation regression. Run python3 -I tools/test-prepare-pages.py."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

TOOLS = Path(__file__).resolve().parent


def put(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value)


def commit(repo):
    def git(*args):
        return subprocess.check_output(["git", "-C", repo, *args], text=True).strip()
    git("init", "-q")
    git("add", "-f", ".")
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
        "-c", "commit.gpgsign=false", "commit", "-qm", "fixture")
    return git("rev-parse", "HEAD")


class PagePrep(unittest.TestCase):
    def test_import_base_reuse_and_seed(self):
        # Real local git inputs and page-tree checks. Stand-ins for yarn and
        # npm record their exact invocations and supply the expected outputs.
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve() / "test project"
            tools = root / "tools"
            tools.mkdir(parents=True)
            for name in ("build.sh", "page-tree.sh", "prepare-pages.sh"):
                shutil.copy(TOOLS / name, tools)
            psio = root / "local psio"
            for name in ("src/lib.ts", "tools/pql-prepare.mjs", "package.json", "package-lock.json", "tsconfig.json"):
                put(psio / "js" / name, name)
            base = root / "psibase"
            put(base / "cmake/PsibaseDependencies.cmake",
                f"FetchContent_Declare(psio\n GIT_REPOSITORY https://invalid.example/psio\n GIT_TAG {commit(psio)}\n)\n")
            for name in ("packages/rust-toolchain.toml", ".pnp.cjs", "yarn.lock"):
                put(base / name, name)
            pin = commit(base)
            put(root / "psibase.lock", f'[pin]\ncommit = "{pin}"\n')
            out = root / "out"
            package = out / "cache" / pin / "share/psibase/packages/CommonApi.psi"
            package.parent.mkdir(parents=True)
            with ZipFile(package, "w") as z:
                z.writestr("site/common-api/common/preferences.js.br", subprocess.check_output(
                    ["node", "-e", 'process.stdout.write(require("zlib").brotliCompressSync(Buffer.from("ok")))']))
            for command, body in {
                "yarn": "mkdir -p .caches/yarn .yarn; echo data > .yarn/install-state.gz",
                "npm": """mkdir -p dist
for file in pql-prepare.js pql-runtime.js pql-runtime.js.map pql-runtime.d.ts pql-errors.js pql-errors.js.map pql-errors.d.ts; do echo "$file" > "dist/$file"; done""",
            }.items():
                put(tools / command, f'#!/bin/sh\nset -eu\necho "{command} $*" >> "$LOG"\n{body}\n')
                (tools / command).chmod(0o755)
            log = root / "log"
            env = dict(os.environ, PATH=f'{tools}:{os.environ["PATH"]}', LOG=str(log),
                       GIT_ALLOW_PROTOCOL="file", GIT_CONFIG_COUNT="1",
                       GIT_CONFIG_KEY_0=f"url.{psio}.insteadOf", GIT_CONFIG_VALUE_0="https://invalid.example/psio")

            def prepare(*args, succeeds=True):
                run = subprocess.run(["sh", tools / "prepare-pages.sh", *args], cwd=root, env=env,
                                     text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
                self.assertEqual(run.returncode == 0, succeeds, run.stdout)
                return run.stdout

            prepare()
            tree = out / "pages" / pin
            source = out / "src" / pin
            self.assertFalse((tree / ".yarn/.yarn").exists())
            self.assertFalse((tree / ".caches/.caches").exists())
            self.assertFalse((base / ".yarn").exists())
            prepare()
            # A base built by CMake already has the Yarn and PSIO outputs.
            tree.rename(root / "seed")
            built = out / "build" / pin
            built.mkdir(parents=True)
            next(out.glob("page-psio.*")).rename(built / "psio-js")
            prepare()
            # Only a transferable page tree and the base packages remain.
            env["GIT_CONFIG_COUNT"] = "0"
            source.rename(root / "old source")
            built.rename(root / "old build")
            prepare()
            tree.rename(root / "other tree")
            prepare("--from", root / "seed")
            self.assertEqual(log.read_text().splitlines(),
                             ["yarn install --immutable", "npm ci --no-audit --no-fund", "npm run build"])
            put(tree / ".psinet/psio-js/dist/pql-prepare.js", "changed")
            self.assertIn("differs", prepare(succeeds=False))


if __name__ == "__main__":
    unittest.main()
