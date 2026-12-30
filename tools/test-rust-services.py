#!/usr/bin/env python3
"""Exercise the Rust service gate on isolated app and Cargo manifests."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

GATE = runpy.run_path(str(Path(__file__).with_name("check-rust-services.py")))
JSON_DEP = '[dependencies]\nserde_json = "1"\n'


class RustServices(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve() / "app"
        self.write("app.toml", 'account = "sample"\n[service]\n')

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        return path

    def crate(self, folder, dependencies="", name=None):
        name = name or Path(folder).name
        return self.write(f"{folder}/Cargo.toml",
                          f'[package]\nname = "{name}"\nversion = "0.1.0"\n' + dependencies)

    def errors(self):
        return GATE["inspect"](self.root)

    def test_cid_graph_and_native_graph(self):
        self.write("dependencies.lock", json.dumps({"packages": {"libraries/ledger-api": {}}}))
        self.write("Cargo.toml", '[workspace.dependencies]\nledger = { path = "stub", package = "ledger-api" }\n')
        self.crate("service", '[dependencies]\nledger = { workspace = true, features = ["json"] }\n')
        self.crate("stub", JSON_DEP, name="ledger-api")
        self.crate("libraries/ledger-api", """
[features]
json = ["dep:parser"]
[dependencies]
parser = { package = "serde_json", version = "1", optional = true }
""")
        errors = self.errors()
        self.assertEqual(len(errors), 2)
        self.assertIn("/libraries/ledger-api/Cargo.toml", errors[0])
        self.assertIn("/stub/Cargo.toml", errors[1])

    def test_alias_and_target_dependencies(self):
        self.crate("service", """
[dependencies]
parser = { package = "serde_json", version = "1" }
[target.'cfg(target_arch = "wasm32")'.dependencies]
second = { package = "serde_json", version = "1" }
[target.'cfg(target_arch = "wasm32")'.dev-dependencies]
serde_json = "1"
""")
        errors = self.errors()
        self.assertEqual(len(errors), 2)
        self.assertIn("dependency parser", errors[0])
        self.assertIn("dependency second", errors[1])

    def test_service_roles_and_implicit_index_path(self):
        self.write("app.toml", """
account = "sample"
[service]
[query]
source = "rust/reader"
[validate]
[nodelocal]
[index.1]
source = "rust/first"
[index.2]
""")
        folders = ["service", "rust/reader", "validate", "nodelocal", "rust/first", "index2"]
        for folder in folders:
            self.crate(folder, JSON_DEP)
        errors = self.errors()
        self.assertEqual(len(errors), len(folders))
        for folder in folders:
            self.assertTrue(any(f"/{folder}/Cargo.toml:" in e for e in errors), folder)

    def test_build_dev_plugin_and_cli_do_not_ship_in_service(self):
        self.write("app.toml", 'account = "sample"\n[service]\n[plugin]\n[cli]\n')
        self.crate("service", """
[dev-dependencies]
serde_json = "1"
[build-dependencies]
tool = { path = "../tool" }
""")
        for folder in ["client-plugin", "cli", "tool"]:
            self.crate(folder, JSON_DEP)
        self.assertEqual(self.errors(), [])

    def test_cpp_file_and_directory_but_rust_manifest_takes_precedence(self):
        self.write("app.toml", '[service]\nsource = "src/Main.cpp"\n[query]\n')
        self.write("src/Main.cpp", "")
        self.write("query/Read.cpp", "")
        self.assertEqual(self.errors(), [])
        self.crate("query", JSON_DEP)
        self.assertEqual(len(self.errors()), 1)

    def test_workspace_paths_and_feature_union(self):
        self.write("app.toml", '[service]\nsource = "rust/engine"\n')
        self.write("rust/Cargo.toml", """
[workspace.dependencies]
helpers = { path = "lib", features = ["left"], default-features = false }
payload = { package = "serde_json", version = "1" }
""")
        self.crate("rust/engine", """
[dependencies]
helpers = { workspace = true, features = ["right"] }
""")
        self.crate("rust/lib", """
[features]
default = ["dep:disabled"]
left = ["dep:payload"]
right = ["dep:extra"]
[dependencies]
payload = { workspace = true, optional = true }
extra = { package = "serde_json", version = "1", optional = true }
disabled = { package = "serde_json", version = "1", optional = true }
""", name="helpers")
        errors = self.errors()
        self.assertEqual(len(errors), 2)
        self.assertIn("dependency extra", errors[0])
        self.assertIn("dependency payload", errors[1])

    def test_nested_feature_propagation_and_disabled_defaults(self):
        self.crate("service", """
[features]
default = ["a"]
a = ["b"]
b = ["a", "worker/parse"]
[dependencies]
worker = { path = "../worker", optional = true, default-features = false }
""")
        self.crate("worker", """
[features]
default = ["dep:disabled"]
parse = ["storage/load"]
[dependencies]
disabled = { package = "serde_json", version = "1", optional = true }
storage = { path = "../storage", optional = true }
""")
        self.crate("storage", """
[features]
load = ["dep:serde_json"]
[dependencies]
serde_json = { version = "1", optional = true }
""")
        errors = self.errors()
        self.assertEqual(len(errors), 1)
        self.assertIn("/storage/Cargo.toml:", errors[0])

    def test_weak_feature_does_not_activate_dependency_but_applies_if_enabled(self):
        self.crate("storage", """
[features]
parse = ["dep:serde_json"]
[dependencies]
serde_json = { version = "1", optional = true }
""")
        for default, expected in [('["storage?/parse"]', 0),
                                  ('["dep:storage", "storage?/parse"]', 1)]:
            with self.subTest(default=default):
                self.crate("service", f"""
[features]
default = {default}
[dependencies]
storage = {{ path = "../storage", optional = true }}
""")
                self.assertEqual(len(self.errors()), expected)

    def test_revisit_shared_crate_when_another_service_enables_a_feature(self):
        self.write("app.toml", "[service]\n[query]\n")
        self.crate("query", '[dependencies]\nshared = { path = "../shared" }\n')
        self.crate("service", '[dependencies]\nshared = { path = "../shared", features = ["parse"] }\n')
        self.crate("shared", """
[features]
parse = ["dep:serde_json"]
[dependencies]
serde_json = { version = "1", optional = true }
""")
        self.assertEqual(len(self.errors()), 1)

    def test_source_must_be_project_local(self):
        self.write("app.toml", '[service]\nsource = "../other"\n')
        self.crate("../other")
        with self.assertRaisesRegex(ValueError, "project-local"):
            self.errors()

    def test_frozen_unused_extern_depends_on_exact_manifest_lock_and_no_use(self):
        manifest = self.crate("service", '[lib]\npath = "src/lib.rs"\n' + JSON_DEP, "frozen")
        self.write("service/src/lib.rs", "mod reader;\n")
        reader = self.write("service/src/reader.rs", "")
        lock = {"sdk": GATE["CARGO"], "profile": "pside-cargo"}
        self.write("pside.lock", json.dumps(lock))
        digest = sha256(manifest.read_bytes()).hexdigest()
        with patch.dict(GATE["UNUSED"], {"frozen": digest}):
            self.assertEqual(self.errors(), [])
            reader.write_text("use serde_json as values;\n")
            self.assertEqual(len(self.errors()), 1)
            reader.write_text("")
            self.write("pside.lock", json.dumps({**lock, "sdk": "different"}))
            self.assertEqual(len(self.errors()), 1)
            self.write("pside.lock", json.dumps(lock))
            manifest.write_text(manifest.read_text() + "# changed\n")
            self.assertEqual(len(self.errors()), 1)

    def test_gate_fails_with_path_and_dependency(self):
        self.crate("service", JSON_DEP)
        with self.assertRaisesRegex(SystemExit, "service/Cargo.toml: production dependency serde_json"):
            GATE["check"]([self.root])


if __name__ == "__main__":
    unittest.main()
