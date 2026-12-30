// Rebuild the two guest crates from the network's Psibase pin. This is a
// release-maintainer tool, not an input to an app build or a node patch.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

const [ide, checkout, destination] = process.argv.slice(2);
if (!destination || process.argv.length !== 5)
  throw Error("usage: node --stack-size=12288 tools/prepare-guest.mjs KIT/ide PSIBASE_REPO OUT|--check");
const read = file => new Uint8Array(readFileSync(file));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const config = JSON.parse(readFileSync(new URL("guest-platform.json", import.meta.url)));
const sdk = file => join(ide, "sdk", file);
const graph = JSON.parse(readFileSync(sdk("cargo/manifest.json")));
const exclude = new Set(Object.values(config.crates).map(s => "/deps/" + s.filename));
const files = graph.files.filter(f => !exclude.has(f.path) && !f.path.startsWith("/work/"));
if (sha(JSON.stringify(files)) !== config.dependenciesSha256)
  throw Error("Use the pinned base Cargo profile for the guest runtime");
const compilerBytes = read(sdk("rust/rustc.wasm"));
if (sha(compilerBytes) !== config.compilerSha256 || graph.compilerSha256 !== config.compilerSha256)
  throw Error("The packaged and maintainer Rust compilers differ");

// Use git objects directly. Local changes, untracked files and host paths
// must not enter either guest library.
const git = (...args) => execFileSync("git", ["--no-replace-objects", "-C", checkout, ...args], { maxBuffer: 16 << 20 });
const roots = ["rust/psibase", "rust/psibase_service", "rust/psibase_names", "packages/user/Ipfs/core"];
const sources = new Map();
for (const key of git("ls-tree", "-rz", "--name-only", config.psibase, "--", ...roots, "rust/Cargo.toml", "rust/Cargo.lock").toString().split("\0")) {
  if (key === "rust/Cargo.lock" || /\.(rs|toml|bin|graphql|json|md|txt)$/.test(key))
    sources.set(key, new Uint8Array(git("cat-file", "blob", config.psibase + ":" + key)));
}
// Keep the protocol value types (schema and virtual server ABI). Actions,
// issuer callbacks and label_of belong to consumer-selected CID libraries.
function remove(file, start, stop = "") {
  const path = "rust/psibase/src/services/" + file;
  const source = new TextDecoder().decode(sources.get(path));
  const a = source.indexOf(start);
  const b = stop ? source.indexOf(stop, a + start.length) : a + start.length;
  if (a < 0 || b <= a || a !== source.lastIndexOf(start)) throw Error("Unexpected source " + file);
  sources.set(path, new TextEncoder().encode(source.slice(0, a) + source.slice(b)));
}
for (const name of ["nft", "invite"])
  remove("mod.rs", "#[allow(non_snake_case)]\npub mod " + name + ";\n");
remove("tokens.rs", "/// WHAT A TOKEN IS CALLED", "/// A token's whole name");
remove("tokens.rs", '#[crate::service(name = "tokens"', "// THE NAMED VALUES OF THE QUERY SCHEMA");
for (const [file, expected] of Object.entries(config.patchedSha256))
  if (sha(sources.get(file)) !== expected) throw Error("Changed guest patch " + file);

const deps = [];
for (const { path, sha256, size } of files) {
  const bytes = read(sdk("cargo/files/" + sha256));
  if (bytes.length !== size || sha(bytes) !== sha256) throw Error("Changed dependency " + path);
  deps.push([path, bytes]);
}
if (destination === "--check") {
  console.log("Guest build inputs verified", config.psibase, deps.length, "dependencies");
  process.exit(0);
}
const { execute, volume } = await import(pathToFileURL(resolve(ide, "cargo-driver.mjs")));
const { default: bootstrap } = await import(pathToFileURL(resolve(sdk("rust/libs.mjs"))));
const compiler = await WebAssembly.compile(compilerBytes);
mkdirSync(destination);
const target = "wasm32-wasip1";
for (const name of bootstrap) {
  const bytes = read(sdk("rust/" + name));
  deps.push(["/sysroot/lib/rustlib/" + target + "/lib/" + name, bytes]);
}
for (const [name, spec] of Object.entries(config.crates)) {
  const dirName = spec.entry.slice(0, -"/src/lib.rs".length);
  const fs = volume();
  for (const [path, bytes] of deps) fs.writeFile(path, bytes);
  for (const [path, bytes] of sources) {
    if ([dirName, "rust/psibase_names", "packages/user/Ipfs/core"].some(root => path.startsWith(root + "/")))
      fs.writeFile("/work/" + path, bytes);
  }
  for (const filename of ["Cargo.toml", "Cargo.lock"])
    fs.writeFile("/work/" + filename, sources.get("rust/" + filename));
  const cwd = "/work/" + dirName;
  const env = {
    ...config.env,
    CARGO_CRATE_NAME: name,
    CARGO_PKG_NAME: name,
    RUST_SYSROOT: "/sysroot",
    TMPDIR: "/tmp",
    PSISERVE_WASM_CWD: cwd,
    PWD: cwd,
    HOME: "/work",
    LANG: "C",
    CARGO: "/sdk/cargo",
    RUSTC: "/sdk/rustc",
    RUSTC_BOOTSTRAP: "1",
    CARGO_MANIFEST_DIR: cwd,
    CARGO_MANIFEST_PATH: cwd + "/Cargo.toml",
    OUT_DIR: "/out",
    TARGET: target,
    HOST: target,
    PROFILE: "release",
  };
  const args = [
    "rustc", "--sysroot", "/sysroot", "--edition=2021", "--target=" + target,
    "-Zwasm-proc-macros", "--crate-name", name, "--crate-type", "rlib",
    "-Clink-arg=--import-undefined", "-Copt-level=" + spec.optLevel,
    "-Ccodegen-units=" + spec.codegenUnits,
    "-Cembed-bitcode=no",
    "-Cstrip=symbols", "-Cpanic=abort", "--color=never",
    "-Ldependency=/deps", "-Ztime-passes",
  ];
  for (const [alias, file] of Object.entries(spec.externs)) {
    const input = "/deps/" + basename(file);
    if (!fs.readFile(input)) throw Error("Missing dependency " + input);
    args.push("--extern", alias + "=" + input);
  }
  for (const feature of spec.cfg) args.push("--cfg", feature);
  const filename = spec.filename;
  args.push(cwd + "/src/lib.rs", "-o", "/out/" + filename);
  console.log("rustc.wasm → " + filename);
  execute(compiler, fs, args, Object.entries(env).map((x) => x.join("=")), true);
  const data = fs.readFile("/out/" + filename);
  if (!data?.length) throw Error("Wasm compiler omitted " + filename);
  if (sha(data) !== spec.sha256 || data.length !== spec.size)
    throw Error("Recompiled guest library differs from pin " + filename + " " + sha(data));
  writeFileSync(join(destination, filename), data, { flag: "wx" });
  deps.push(["/deps/" + filename, data]);
}
