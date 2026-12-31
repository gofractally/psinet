// Builds the network's platform: every library of Psibase an app links, from
// one Psibase commit, with the SDK's own compiler. The SDK holds no library
// of Psibase, so this is the one place they come from.
//
//   node --stack-size=12288 tools/platform/build.mjs KIT PSIBASE_GIT COMMIT PSIO_GIT CRATES NEW_OUTPUT [--expect platform.lock]
//
// KIT          an installed PsiSDK (the folder that holds ide/)
// PSIBASE_GIT  a git repository that holds COMMIT, the Psibase commit
// PSIO_GIT     a git repository that holds the psio commit COMMIT names
// CRATES       a folder of <package>-<version>.crate archives, as fetched
// NEW_OUTPUT   a folder this makes: platform.lock, and the platform in a
//              folder named by its handle
//
// Sources are read from git objects, never from a working tree. recipe.json
// says which crates are compiled, with which settings; nothing is taken from
// the network and no program of the machine but git is run.
import { readFileSync, mkdirSync, writeFileSync, renameSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const expect = argv.length === 8 && argv[6] === "--expect" ? argv[7] : undefined;
if (argv.length !== (expect ? 8 : 6) || argv.slice(0, 6).some(word => word.startsWith("-")))
  throw Error("Usage: node --stack-size=12288 build.mjs KIT PSIBASE_GIT COMMIT PSIO_GIT CRATES NEW_OUTPUT [--expect platform.lock]");
const [kit, psibaseGit, commit, psioGit, crates, out] = argv;
const target = "wasm32-wasip1";
const read = file => new Uint8Array(readFileSync(file));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const text = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const bytesOf = string => new TextEncoder().encode(string);
const encode = value => bytesOf(JSON.stringify(value, null, 2) + "\n");
const digest = (path, bytes) => ({ path, sha256: sha(bytes), size: bytes.length });

// ---- the SDK: its compiler, and the outside libraries a platform may link ----
const ide = resolve(kit, "ide"), sdk = file => join(ide, "sdk", file);
const load = file => import(pathToFileURL(join(ide, file)));
const { platformABI } = await load("platform-abi.mjs");
const { verifyPlatform, guestCrate } = await load("platform.mjs");
const { base32, fileNode, folderNode } = await load("provider-cid.mjs");
const { execute, volume } = await load("cargo-driver.mjs");
const { default: bootstrap } = await import(pathToFileURL(sdk("rust/libs.mjs")));
const { abi, abiSha256, format } = platformABI;
const graph = JSON.parse(readFileSync(sdk("cargo/manifest.json")));
const compilerBytes = read(sdk("rust/rustc.wasm"));
assert.equal(abi.target, target);
assert.equal(graph.target, target);
assert.equal(graph.compilerSha256, abi.compiler.sha256);
assert.equal(sha(compilerBytes), abi.compiler.sha256, "the SDK's compiler is not the one its record names");
assert.equal(sha(JSON.stringify(abi)), abiSha256);

const crateOf = path => {
  const m = /^\/deps\/(?:lib([a-z][a-z0-9_]*)(?:-[0-9a-f]{16})?\.rlib|([a-z][a-z0-9_]*)-[0-9a-f]{16}\.wasm)$/.exec(path);
  return m ? m[1] ?? m[2] : undefined;
};
const inputs = new Map(), outside = new Map();
for (const { path, sha256, size } of graph.files) {
  if (path.startsWith("/work/")) continue;
  assert(!path.startsWith("/deps/") || !guestCrate(path.slice(6)), "this SDK holds a library of Psibase: " + path);
  const bytes = read(sdk("cargo/files/" + sha256));
  assert(bytes.length === size && sha(bytes) === sha256, "changed SDK input " + path);
  inputs.set(path, bytes);
  const crate = crateOf(path);
  if (crate) outside.set(crate, [...(outside.get(crate) ?? []), path.slice(6)]);
}
// What a platform may link is the ABI's own list: the record an app's build
// is later held to.
assert.deepEqual([...inputs.keys()].filter(path => path.startsWith("/deps/")).sort(),
  abi.dependencies.map(file => file.path).sort());
for (const name of bootstrap)
  inputs.set("/sysroot/lib/rustlib/" + target + "/lib/" + name, read(sdk("rust/" + name)));
const compiler = await WebAssembly.compile(compilerBytes);

// ---- the sources: git objects of the two commits, and the fetched archives ----
const git = (repo, args, input) => execFileSync("git", ["--no-replace-objects", "-C", resolve(repo), ...args],
  { maxBuffer: 512 << 20, input });
const blob = (repo, at, path) => new Uint8Array(git(repo, ["cat-file", "blob", at + ":" + path]));
function held(repo, at) {
  assert.match(at, /^[0-9a-f]{40}$/);
  assert.equal(git(repo, ["rev-parse", "--verify", at + "^{commit}"]).toString().trim(), at);
}
// Every file under one folder of a commit, by its path in the repository.
function tree(repo, at, root) {
  const rows = [];
  for (const row of git(repo, ["ls-tree", "-rz", at, "--", root]).toString().split("\0")) {
    if (!row) continue;
    const [, mode, kind, id, path] = /^(\d+) (\w+) ([0-9a-f]+)\t(.*)$/s.exec(row);
    assert(kind === "blob" && (mode === "100644" || mode === "100755"), "not a plain file: " + path);
    rows.push({ id, path });
  }
  assert(rows.length, "no " + root + " at " + at);
  const files = new Map();
  const all = git(repo, ["cat-file", "--batch"], rows.map(row => row.id).join("\n") + "\n");
  let offset = 0;
  for (const { id, path } of rows) {
    const end = all.indexOf(10, offset);
    const [got, kind, size] = all.subarray(offset, end).toString().split(" ");
    assert(got === id && kind === "blob");
    files.set(path, new Uint8Array(all.subarray(end + 1, end + 1 + Number(size))));
    offset = end + 1 + Number(size) + 1;
  }
  return files;
}
// The plain files of a crate archive, under the folder it names itself by.
function archive(bytes, root) {
  const tar = gunzipSync(bytes, { maxOutputLength: 64 << 20 });
  const files = new Map();
  let long;
  for (let at = 0; at + 512 <= tar.length;) {
    const head = tar.subarray(at, at + 512);
    if (head.every(byte => byte === 0)) break;
    const field = (from, length) => {
      const part = head.subarray(from, from + length), end = part.indexOf(0);
      return part.subarray(0, end < 0 ? length : end).toString("utf8");
    };
    const size = parseInt(field(124, 12).trim() || "0", 8);
    const kind = String.fromCharCode(head[156] || 48);
    const body = tar.subarray(at + 512, at + 512 + size);
    assert.equal(body.length, size, "a cut archive");
    at += 512 + Math.ceil(size / 512) * 512;
    if (kind === "L") { long = body.toString("utf8").replace(/\0+$/, ""); continue; }
    if (kind === "x") {
      long = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(body.toString("utf8"))?.[1] ?? long;
      continue;
    }
    if (kind === "g" || kind === "5") continue;
    const name = long ?? (field(345, 155) ? field(345, 155) + "/" + field(0, 100) : field(0, 100));
    long = undefined;
    assert(kind === "0" && name.startsWith(root + "/") && !name.split("/").includes(".."),
      "not a plain file of " + root + ": " + name);
    files.set(name.slice(root.length + 1), new Uint8Array(body));
  }
  return files;
}
// A patch names its lines by their text: each change goes where the lines
// around it are found, and they must be found in one place only.
function patch(files, patchText, name) {
  const lines = patchText.split("\n");
  if (lines.at(-1) === "") lines.pop();
  let at = 0, changed = 0;
  while (at < lines.length) {
    assert(lines[at].startsWith("--- a/") && lines[at + 1] === "+++ b/" + lines[at].slice(6), name + ": not a patch of one file's lines");
    const path = lines[at].slice(6);
    at += 2;
    assert(files.has(path), name + ": no " + path);
    const source = text(files.get(path)).split("\n");
    while (at < lines.length && lines[at].startsWith("@@")) {
      const counts = /^@@ -\d+,(\d+) \+\d+,(\d+) @@/.exec(lines[at++]);
      const before = [], after = [];
      for (; at < lines.length && !lines[at].startsWith("@@") && !lines[at].startsWith("--- a/"); at++) {
        const mark = lines[at][0], rest = lines[at].slice(1);
        assert(mark === " " || mark === "-" || mark === "+", name + ": an unexpected line");
        if (mark !== "+") before.push(rest);
        if (mark !== "-") after.push(rest);
      }
      assert(before.length === Number(counts[1]) && after.length === Number(counts[2]), name + ": a change of the wrong length");
      const places = [];
      for (let line = 0; line + before.length <= source.length; line++)
        if (before.every((value, index) => source[line + index] === value)) places.push(line);
      assert.equal(places.length, 1, name + ": the lines of a change are in " + places.length + " places of " + path);
      source.splice(places[0], before.length, ...after);
      changed++;
    }
    files.set(path, bytesOf(source.join("\n")));
  }
  assert(changed, name + ": no change");
}

held(psibaseGit, commit);
const declared = /FetchContent_Declare\(psio\s+GIT_REPOSITORY\s+(https:\/\/\S+?)(?:\.git)?\s+GIT_TAG\s+([0-9a-f]{40})\s/
  .exec(text(blob(psibaseGit, commit, "cmake/PsibaseDependencies.cmake")));
assert(declared, "the commit names no psio commit");
const [, psioRepository, psioCommit] = declared;
held(psioGit, psioCommit);
const repository = { psibase: [psibaseGit, commit], psio: [psioGit, psioCommit] };
// What the platform is made of is named by content: the git id of each folder
// read. A later commit that leaves those folders as they are makes the same
// platform, with the same handle.
const source = {
  psibase: { repository: "https://github.com/gofractally/psibase", trees: {} },
  psio: { repository: psioRepository, trees: {} },
};
// The commit's own lock says which outside crates its macro modules are
// made of, and the bytes of each. A library of another workspace of the
// commit names that workspace's lock in its recipe row (`lock`).
const locks = new Map();
function lockOf(path) {
  if (!locks.has(path)) {
    const entries = new Map();
    for (const entry of text(blob(psibaseGit, commit, path)).split("\n[[package]]\n").slice(1)) {
      const value = key => new RegExp("^" + key + ' = "([^"]*)"$', "m").exec(entry)?.[1];
      entries.set(value("name") + "@" + value("version"), value("checksum"));
    }
    locks.set(path, entries);
  }
  return locks.get(path);
}
const locked = lockOf("rust/Cargo.lock");
function versionOf(name, lock = "rust/Cargo.lock") {
  const found = [...lockOf(lock).keys()].filter(key => key.startsWith(name + "@"));
  assert.equal(found.length, 1, lock + " of the commit has " + found.length + " versions of " + name);
  return found[0].slice(name.length + 1);
}

const recipeBytes = read(join(here, "recipe.json"));
const recipe = JSON.parse(text(recipeBytes));
assert.equal(recipe.format, 1);
const patches = [];

// ---- compile, in the recipe's order ----
const built = new Map(), platform = new Map(), helpers = [];
// A dependency is a crate built here (`crate`, or `crate@version` where two
// versions are built), or the SDK's one library of that crate, or, where the
// SDK holds the crate more than once, the one named: `crate=file`.
function dependency(of, word) {
  if (built.has(word)) return built.get(word);
  const [crate, file] = word.split("=");
  const own = outside.get(crate) ?? [];
  if (file) assert(own.includes(file), of + ": the SDK holds no " + file);
  else assert.equal(own.length, 1, of + ": " + word + " is neither built here nor one library of the SDK");
  return file ?? own[0];
}
function compile(crate, version, files, dir, entry = "src/lib.rs") {
  const { package: name, crate: library, kind, edition = "2021", cfg = [], deps = [], opt = "s", units = 1 } = crate;
  const module = kind === "proc-macro";
  assert(module || kind === "rlib");
  const tag = sha(name + "@" + version).slice(0, 16);
  const file = module ? library + "-" + tag + ".wasm" : "lib" + library + "-" + tag + ".rlib";
  assert(files.has(dir + "/" + entry), name + ": no " + entry);
  const fs = volume();
  for (const [path, bytes] of inputs) fs.writeFile(path, bytes);
  for (const [path, bytes] of files) fs.writeFile("/work/" + path, bytes);
  const args = ["rustc", "--sysroot", "/sysroot", "--target=" + target, "--edition=" + edition,
    "-Zwasm-proc-macros", "--crate-name", library, "--crate-type", kind,
    "-Clink-arg=--import-undefined", "-Copt-level=" + opt, "-Ccodegen-units=" + units,
    "-Cembed-bitcode=no", "-Cpanic=abort", "-Cstrip=symbols", "--cap-lints", "allow",
    "--color=never", "-Ldependency=/deps", "-Cmetadata=" + tag];
  for (const value of cfg) args.push("--cfg", value);
  for (const word of deps) args.push("--extern", word.split(/[@=]/)[0] + "=/deps/" + dependency(name, word));
  if (module) args.push("--extern", "proc_macro");
  args.push("/work/" + dir + "/" + entry, "-o", "/out/" + file);
  const [major, minor, rest] = version.split(".");
  const env = {
    RUST_SYSROOT: "/sysroot", TMPDIR: "/tmp", PSISERVE_WASM_CWD: "/work/" + dir, PWD: "/work/" + dir,
    HOME: "/work", LANG: "C", CARGO: "/sdk/cargo", RUSTC: "/sdk/rustc", RUSTC_BOOTSTRAP: "1",
    CARGO_CRATE_NAME: library, CARGO_MANIFEST_DIR: "/work/" + dir, CARGO_MANIFEST_PATH: "/work/" + dir + "/Cargo.toml",
    CARGO_PKG_NAME: name, CARGO_PKG_VERSION: version, CARGO_PKG_VERSION_MAJOR: major,
    CARGO_PKG_VERSION_MINOR: minor, CARGO_PKG_VERSION_PATCH: rest, CARGO_PKG_VERSION_PRE: "",
    CARGO_PKG_AUTHORS: "", CARGO_PKG_DESCRIPTION: "", CARGO_PKG_HOMEPAGE: "", CARGO_PKG_REPOSITORY: "",
    CARGO_PKG_LICENSE: "", CARGO_PKG_LICENSE_FILE: "", CARGO_PKG_README: "", CARGO_PKG_RUST_VERSION: "",
    SOURCE_DATE_EPOCH: "946684800", OUT_DIR: "/out", TARGET: target, HOST: target, PROFILE: "release",
  };
  const started = Date.now();
  execute(compiler, fs, args, Object.entries(env).map(pair => pair.join("=")), true);
  const made = fs.readFile("/out/" + file);
  assert(made?.length, "the compiler left no " + file);
  const bytes = new Uint8Array(made);
  // A library that held a path of this machine would differ on the next.
  for (const local of ["/Users/", "/home/"]) assert(!Buffer.from(bytes).includes(local), "a path of this machine is in " + file);
  console.log(`${file}: ${bytes.length} bytes, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  inputs.set("/deps/" + file, bytes);
  for (const word of [library, library + "@" + version]) {
    // Two versions of one crate are told apart by `crate@version` alone.
    if (word === library && recipe.helpers.filter(other => other.crate === library).length > 1) continue;
    assert(!built.has(word));
    built.set(word, file);
  }
  return { file, bytes };
}

for (const crate of recipe.helpers) {
  const { package: name, version, replace } = crate;
  const root = name + "-" + version, checksum = locked.get(name + "@" + version);
  assert(checksum, "the commit's lock does not name " + root);
  const packed = read(join(crates, root + ".crate"));
  assert.equal(sha(packed), checksum, root + ".crate is not the file the commit's lock names");
  const files = new Map([...archive(packed, root)].map(([path, bytes]) => [root + "/" + path, bytes]));
  if (replace) {
    // An outside crate that switches a thing off by the target's name: the
    // recipe says which text is replaced and in how many places it must be.
    let found = 0;
    for (const [path, bytes] of files) {
      if (!path.endsWith(".rs")) continue;
      const parts = text(bytes).split(replace.from);
      found += parts.length - 1;
      if (parts.length > 1) files.set(path, bytesOf(parts.join(replace.to)));
    }
    assert.equal(found, replace.count, root + ": the text to replace is in " + found + " places");
  }
  compile(crate, version, files, root);
  helpers.push({ package: name, version, sha256: checksum });
}
for (const crate of recipe.libraries) {
  const [repo, at] = repository[crate.source];
  const files = new Map();
  for (const folder of [crate.root, ...(crate.trees ?? [])]) {
    for (const [path, bytes] of tree(repo, at, folder)) files.set(path, bytes);
    source[crate.source].trees[folder] = git(repo, ["rev-parse", "--verify", at + ":" + folder]).toString().trim();
  }
  if (crate.patch) {
    const bytes = read(join(here, crate.patch));
    patch(files, text(bytes), crate.patch);
    patches.push(digest("tools/platform/" + crate.patch, bytes));
  }
  const { file, bytes } = compile(crate, versionOf(crate.package, crate.lock), files, crate.root);
  if (!crate.inside) platform.set(file, bytes);
}

// ---- the platform: the libraries, and the record that lists them ----
const names = [...platform.keys()].sort();
const guests = names.map(name => digest("/deps/" + name, platform.get(name)));
const folder = new Map([["abi.json", encode({
  format: 1, compiler: abi.compiler.sha256, target,
  compatibility: {
    format, abiSha256, abi,
    source: Object.fromEntries(Object.entries(source).map(([name, { repository, trees }]) =>
      [name, { repository, trees: Object.fromEntries(Object.entries(trees).sort(([a], [b]) => a < b ? -1 : 1)) }])),
    recipe: { file: digest("tools/platform/recipe.json", recipeBytes), patches, helpers },
  },
  guests,
})]]);
for (const name of names) folder.set(name, platform.get(name));
const children = [];
for (const [name, bytes] of folder) children.push({ ...await fileNode(bytes), name: bytesOf(name) });
const handle = base32((await folderNode(children)).cid);
const pin = { format: 1, handle, abi: abiSha256 };
await verifyPlatform(pin, folder);
const lock = encode(pin);
if (expect) assert(Buffer.from(lock).equals(readFileSync(expect)), "this platform is " + handle + ", not the one " + expect + " names");

const output = resolve(out);
mkdirSync(dirname(output), { recursive: true });
const scratch = mkdtempSync(join(dirname(output), ".platform-"));
try {
  mkdirSync(join(scratch, "made", handle), { recursive: true });
  for (const [name, bytes] of folder) writeFileSync(join(scratch, "made", handle, name), bytes);
  writeFileSync(join(scratch, "made", "platform.lock"), lock);
  renameSync(join(scratch, "made"), output);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
console.log(`Verified platform ${handle}: ${names.length} libraries of Psibase ${commit}`);
