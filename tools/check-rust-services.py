"""Reject serde_json in the production Rust service graph before invoking the SDK.

Walk local dependencies only. The psibase pin and compiled external libraries
belong to the platform build. Tests, CLI tools and UI plugins are separate
targets. No Cargo execution, network access or target toolchain is required.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import tomllib

ROOT = Path(__file__).resolve().parents[1]

# This cargo profile rejects even deletion of an unused extern. Remove these
# two entries when the next SDK regenerates the baseline query manifests.
# A source reference or a change in the lock or manifest still fails.
CARGO = "c87f17a6d189a463d8016b2e22c6e031f622b0d8358276ecae2065c84e745db9"
UNUSED = {
    "r-tickets": "d5966a088b47824ccd734a215f748ca33660f9497811a52e893e81db0ba48d5a",
    "r-oply": "5c50172154f3a1a7e358118b44d6adc04bcc832c54c5582dc24ed167603cdf06",
}


def read(path):
    return tomllib.loads(path.read_text())


def unused_extern(root, path, doc):
    name = doc["package"]["name"]
    if UNUSED.get(name) != sha256(path.read_bytes()).hexdigest():
        return False
    lock = json.loads((root / "pside.lock").read_bytes())
    if lock.get("sdk") != CARGO or lock.get("profile") != "pside-cargo":
        return False
    entry = (path.parent / doc["lib"]["path"]).resolve()
    return (entry.is_file() and entry.is_relative_to(root)
            and not any(re.search(r"\bserde_json\b", p.read_text())
                        for p in entry.parent.rglob("*.rs")))


def dependency(folder, root, alias, spec):
    spec = spec if isinstance(spec, dict) else {}
    if not spec.get("workspace"):
        return folder, spec
    for parent in [folder, *folder.parents]:
        manifest = parent / "Cargo.toml"
        if manifest.is_file():
            workspace = read(manifest).get("workspace", {}).get("dependencies", {})
            if alias in workspace:
                base = workspace[alias]
                base = base if isinstance(base, dict) else {}
                return parent, {**base, **spec,
                                "features": base.get("features", []) + spec.get("features", [])}
        if parent == root:
            break
    # Prepared SDK crates can be declared with workspace=true even when the
    # SDK provides the workspace. Still check the published crate name.
    return folder, spec


def enabled(features, names):
    active = set()
    todo = list(names)
    while todo:
        name = todo.pop()
        if name not in active:
            active.add(name)
            todo.extend(features.get(name, []))
            if "/" in name and "?/" not in name:
                todo.append(name.split("/")[0])
    return active


def inspect(folder):
    root = Path(folder).resolve()
    roles = read(root / "app.toml")
    # app-deps stages verified mounts in the temporary audit tree. Cargo's
    # workspace manifest may point at a native adapter while the SDK resolves
    # the same dependency from its CID. Check both graphs, including aliases.
    lock = root / "dependencies.lock"
    mounts = {}
    if lock.is_file():
        for mount in json.loads(lock.read_bytes()).get("packages", {}):
            if re.fullmatch(r"libraries/[a-zA-Z0-9_-]+", mount):
                folder = (root / mount).resolve()
                if not folder.is_relative_to(root):
                    raise ValueError(f"{mount}: expected a project-local dependency")
                if (folder / "Cargo.toml").is_file():
                    mounts[folder.name.replace("-", "_")] = folder
    failures, visited = set(), {}
    pending = []
    for key in ("service", "query", "validate", "index", "nodelocal"):
        if key not in roles:
            continue
        for n, role in roles[key].items() if key == "index" else [("", roles[key])]:
            source = (root / role.get("source", key + n)).resolve()
            if not source.is_relative_to(root):
                raise ValueError(f"{source}: expected project-local source")
            is_cpp = source.is_file() and source.suffix == ".cpp"
            if source.is_dir() and not (source / "Cargo.toml").is_file():
                is_cpp = any(source.rglob("*.cpp"))
            if not is_cpp:
                pending.append((source, {"default", *role.get("features", [])}))
    while pending:
        folder, requested = pending.pop()
        if folder in visited and requested <= visited[folder]:
            continue
        path = folder / "Cargo.toml"
        doc = read(path)
        active = enabled(doc.get("features", {}), visited.get(folder, set()) | requested)
        visited[folder] = active
        for table in [doc, *doc.get("target", {}).values()]:
            for alias, raw in table.get("dependencies", {}).items():
                base, dep = dependency(folder, root, alias, raw)
                if dep.get("optional") and not {alias, "dep:" + alias} & active:
                    continue
                if dep.get("package", alias).replace("-", "_") == "serde_json":
                    if not unused_extern(root, path, doc):
                        failures.add(f"{path}: production dependency {alias}. Use typed PSSZ "
                                     "internally, typed PSIO at external JSON boundaries, "
                                     "or dev-dependencies for fixtures.")
                    continue
                children = set()
                if "path" in dep:
                    children.add((base / dep["path"]).resolve())
                mounted = mounts.get(dep.get("package", alias).replace("-", "_"))
                if mounted:
                    children.add(mounted)
                for child in children:
                    if child.is_relative_to(root):
                        names = set(dep.get("features", []))
                        if dep.get("default-features", True):
                            names.add("default")
                        names.update(f.split("/", 1)[1] for f in active
                                     if f.startswith((alias + "/", alias + "?/")))
                        pending.append((child, names))
    return sorted(failures)


def check(roots):
    errors = [error for root in roots for error in inspect(root)]
    if errors:
        raise SystemExit("\n".join(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("projects", nargs="*", type=Path,
                        help="App folders (default: Fuel and all app submodules)")
    args = parser.parse_args()
    check(args.projects or [ROOT / "fuel", *sorted((ROOT / "apps").iterdir())])
