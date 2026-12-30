// Offline producer for a trusted PsiSDK kit and a local Psibase object store.
// Nothing supplied by the platform consumer is run here.
import { readFile, writeFile, mkdir, mkdtemp, rename, rm, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const sha = data => createHash('sha256').update(data).digest('hex');
const digest = (path,b) => ({path,sha256:sha(b),size:b.length});
const encode = value => Buffer.from(JSON.stringify(value,null,2)+'\n');
const json = async file => JSON.parse(await readFile(file));
const target = 'wasm32-wasip1';
const [kit,repo,profile,out,mode,local] = process.argv.slice(2);
if (!out || !/^[a-z][a-z0-9-]*$/.test(profile) ||
    ![undefined,'--check','--pack'].includes(mode) ||
    process.argv.length !== (mode === '--pack' ? 8 : mode ? 7 : 6))
  throw Error('Usage: node build.mjs KIT PSIBASE_GIT PROFILE NEW_OUTPUT [--check | --pack BUILT_RLIB_DIR]');
const ide = resolve(kit,'ide'), git = resolve(repo);
const source = await json(join(here,'profiles',profile+'.json'));
const {abiSha256,compilerRelease,psio,driver,edgesSha256,...config} = await json(join(here,'toolchain.json'));
const {platformABI} = await import(pathToFileURL(join(ide,'platform-abi.mjs')));
const {verifyPlatform,guestFiles} = await import(pathToFileURL(join(ide,'platform.mjs')));
const {abi,format} = platformABI;
assert.equal(abi.target,target);
assert.equal(abi.compiler.sha256,config.compilerSha256);
assert.equal(sha(JSON.stringify(abi)),abiSha256);
assert.equal(platformABI.abiSha256,abiSha256);
assert.match(source.psibase,/^[0-9a-f]{40}$/);
assert.equal(execFileSync('git',['--no-replace-objects','-C',git,'rev-parse','--verify',source.psibase+'^{commit}'],{encoding:'utf8'}).trim(),source.psibase);

const spec = {psibase:source.psibase,compilerSha256:config.compilerSha256,
  dependenciesSha256:config.dependenciesSha256,patchedSha256:source.patchedSha256,
  env:config.env,crates:config.crates};
const configBytes = () => encode(spec);
const externs = await readFile(join(here,'tools/guest-externs.json'));
assert.equal(sha(externs),edgesSha256);
const edges = JSON.parse(externs);
for (const [name,crate] of Object.entries(spec.crates)) {
  Object.assign(crate,source.outputs[name]);
  edges[crate.filename] = Object.values(crate.externs);
}
assert.deepEqual(Object.values(spec.crates).map(c=>c.filename),guestFiles);
const closure = new Set();
function visit(file) {
  if (closure.has(file)) return;
  closure.add(file);
  if (!file.endsWith('.wasm')) {
    assert(Object.hasOwn(edges,file),'Missing build record for '+file);
    for (const dep of edges[file]) visit(dep);
  }
}
for (const file of guestFiles) visit(file);
assert.deepEqual([...closure].filter(x=>!guestFiles.includes(x)).sort(),
   abi.dependencies.map(f=>basename(f.path)).sort());
// Psibase has removed Invite in the newer sources. The earlier profiles
// deliberately keep their original producer and output hashes.
const removeModules = source.inviteRemoved ? ['nft'] : ['nft','invite'];
// A second exact compiler kit moved only the client runtime. The guest
// never links that library. Require the two inventories to agree on every
// other byte, and keep the original producer record for reproducibility.
let buildConfig = configBytes();
if (source.rebuildInputsSha256) {
  const graph = await json(join(ide,'sdk/cargo/manifest.json'));
  const files = graph.files.filter(f=>!f.path.startsWith('/work/') &&
    !guestFiles.includes(basename(f.path)));
  const actual = sha(JSON.stringify(files));
  if (actual !== spec.dependenciesSha256) {
    assert.equal(actual,source.rebuildInputsSha256);
    const client = f=>/^\/deps\/libpsibase_client_plugin-[0-9a-f]+\.rlib$/.test(f.path);
    const matches = files.filter(client);
    assert.equal(matches.length,1);
    assert(client(source.clientSource));
    assert(!closure.has(basename(matches[0].path)));
    assert(!closure.has(basename(source.clientSource.path)));
    const original = files.map(f=>client(f)?source.clientSource:f);
    assert.equal(sha(JSON.stringify(original)),spec.dependenciesSha256);
    buildConfig = encode({...spec,dependenciesSha256:actual});
  }
}
let template = await readFile(join(here,'tools/prepare-guest.mjs'),'utf8');
if (source.inviteRemoved) {
  const both = 'for (const name of ["nft", "invite"])';
  assert.equal(template.split(both).length,2);
  template = template.replace(both, 'for (const name of ["nft"])');
}
const marker = '// Keep the protocol value types';
assert.equal(template.split(marker).length,2);
const tool = Buffer.from(source.readerInGuest
  ? template.replace(marker,await readFile(join(here,'tools/checker-reader.inc'),'utf8')+marker)
  : template);
function invocation(name,spec,env) {
  const cwd='/work/'+spec.entry.slice(0,-'/src/lib.rs'.length);
  const args=['rustc','--sysroot','/sysroot','--edition=2021','--target='+target,
    '-Zwasm-proc-macros','--crate-name',name,'--crate-type','rlib',
    '-Clink-arg=--import-undefined','-Copt-level='+spec.optLevel,
    '-Ccodegen-units='+spec.codegenUnits,'-Cembed-bitcode=no','-Cstrip=symbols',
    '-Cpanic=abort','--color=never','-Ldependency=/deps','-Ztime-passes'];
  for(const [alias,file] of Object.entries(spec.externs))args.push('--extern',alias+'=/deps/'+file);
  for(const cfg of spec.cfg)args.push('--cfg',cfg);
  args.push(cwd+'/src/lib.rs','-o','/out/'+spec.filename);
  return {args,host:spec.rustcHost,env:{...env,
    CARGO_CRATE_NAME:name,CARGO_PKG_NAME:name,RUST_SYSROOT:'/sysroot',TMPDIR:'/tmp',
    PSISERVE_WASM_CWD:cwd,PWD:cwd,HOME:'/work',LANG:'C',CARGO:'/sdk/cargo',RUSTC:'/sdk/rustc',
    RUSTC_BOOTSTRAP:'1',CARGO_MANIFEST_DIR:cwd,CARGO_MANIFEST_PATH:cwd+'/Cargo.toml',
    OUT_DIR:'/out',TARGET:target,HOST:target,PROFILE:'release'}};
}

const output = resolve(out);
await mkdir(dirname(output),{recursive:true});
const scratch = await mkdtemp(join(dirname(output),'.guest-'));
try {
  const stage = join(scratch,'export'), artifacts = local ? resolve(local) : join(scratch,'artifacts');
  const builder = join(scratch,'prepare-guest.mjs');
  await writeFile(builder,tool);
  await writeFile(join(scratch,'guest-platform.json'),buildConfig);
  execFileSync(process.execPath,
    ['--stack-size=12288',builder,ide,git,mode?'--check':artifacts],{stdio:'inherit'});
  if (mode!=='--check') {
    const tree = new Map();
    const guests = [], recipes = {}, invocations = {};
    assert.deepEqual((await readdir(artifacts)).sort(),[...guestFiles].sort());
    for (const [name,crate] of Object.entries(spec.crates)) {
      const {optLevel,codegenUnits,rustcHost,filename} = crate;
      const bytes = await readFile(join(artifacts,filename));
      const row = digest('/deps/'+filename,bytes);
      assert.equal(row.size,crate.size);
      assert.equal(row.sha256,crate.sha256);
      tree.set(filename,bytes);
      guests.push(row);
      recipes[name] = {optLevel,codegenUnits,rustcHost};
      invocations[name] = invocation(name,crate,spec.env);
    }
    const recipe = {
      buildTool:digest('tools/prepare-guest.mjs',tool),
      guestConfig:digest('tools/guest-platform.json',configBytes()),
      edgesSha256,driver:source.driver ?? driver,maintainerInputsSha256:config.dependenciesSha256,
      transforms:{removeModules,removeTokens:['label_of','service','issuer'],
        patchedSha256:spec.patchedSha256},invocations
    };
    // Preserve the first producer's driver digest for byte-exact rebuilds.
    // A later kit can reproduce the release only when both guest hashes match.
    const compatibility = {format,abiSha256,abi,
      source:{psibase:'https://github.com/gofractally/psibase/tree/'+spec.psibase,psio,compilerRelease},
      recipe,artifacts:guests};
    tree.set('abi.json',encode({format:1,compiler:spec.compilerSha256,target,compatibility,guests,recipes}));
    const handle = source.handle;
    const pin = {format:1,handle,abi:abiSha256};
    await verifyPlatform(pin,tree);
    await mkdir(join(stage,handle),{recursive:true});
    for (const [file,bytes] of tree) await writeFile(join(stage,handle,file),bytes);
    await writeFile(join(stage,'platform.lock'),encode(pin));
    await rename(stage,output);
    console.log('Verified platform',handle);
  }
} finally {
  await rm(scratch,{recursive:true,force:true});
}
