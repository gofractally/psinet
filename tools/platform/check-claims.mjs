// Exercise the exact linked libraries with independent, signed transaction
// and checker-list test vectors from the corresponding Psibase commit.
import { readFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

if (process.argv.length!==5)
  throw Error('Usage: node --stack-size=12288 check-claims.mjs KIT PSIBASE_GIT OUTPUT');
const [kit,repo,pkg]=process.argv.slice(2);
const sdk=resolve(kit,'ide');
const read=p=>new Uint8Array(readFileSync(p));
const json=p=>JSON.parse(readFileSync(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const {volume,execute}=await import(pathToFileURL(join(sdk,'cargo-driver.mjs')));
const {platformFiles,verifyPlatform}=await import(pathToFileURL(join(sdk,'platform.mjs')));
const {default:bootstrap}=await import(pathToFileURL(join(sdk,'sdk/rust/libs.mjs')));
const pin=json(join(pkg,'platform.lock'));
const profile=json(new URL('profiles/claims.json',import.meta.url));
assert.equal(pin.handle,profile.handle);
const tree=new Map(platformFiles.map(k=>[k,read(join(pkg,pin.handle,k))]));
const manifest=await verifyPlatform(pin,tree);
const info=JSON.parse(new TextDecoder().decode(tree.get("abi.json"))).compatibility;
const revision=profile.psibase;
assert.equal(info.source.psibase,'https://github.com/gofractally/psibase/tree/'+revision);
const fs=volume(),abi=info.abi;
function mount(p,data,digest){assert.equal(sha(data),digest);fs.writeFile(p,data)}
for(const row of [...abi.dependencies,...abi.sysroot]){
 const file=basename(row.path);
 const src=bootstrap.includes(file) ? 'sdk/rust/'+file : 'sdk/cargo/files/'+row.sha256;
 mount(row.path,read(join(sdk,src)),row.sha256);
}
for(const row of manifest.guests)mount(row.path,tree.get(basename(row.path)),row.sha256);
const compilerBytes=read(join(sdk,abi.compiler.path));
assert.equal(sha(compilerBytes),abi.compiler.sha256);
const compiler=await WebAssembly.compile(compilerBytes);
const code=read(new URL("tools/check-claims.rs",import.meta.url)),entry="/work/src/lib.rs",output="/out/claim.wasm";
fs.writeFile(entry,code);
fs.writeFile('/work/Cargo.toml',new TextEncoder().encode('[package]\nname="claim_probe"\nversion="0.1.0"\nedition="2021"\n'));
const args=['rustc','--sysroot','/sysroot','--edition=2021','--target='+abi.target,
    '-Zwasm-proc-macros','--crate-name','claim_probe','--crate-type','cdylib',
    '-Clink-arg=--import-undefined','-Copt-level=s','-Ccodegen-units=1',
    '-Cembed-bitcode=no','-Cstrip=symbols','-Cpanic=abort','--color=never',
    '-Ldependency=/deps','--extern','psibase=/deps/libpsibase.rlib',
    '--extern','psio='+abi.dependencies.find(f=>/^\/deps\/libpsio-\w+\.rlib$/.test(f.path)).path,
    entry,'-o',output];
const env=["CARGO_CRATE_NAME=claim_probe","CARGO_PKG_NAME=claim_probe","RUST_SYSROOT=/sysroot","TMPDIR=/tmp",
 "PSISERVE_WASM_CWD=/work","PWD=/work","HOME=/work","LANG=C","CARGO=/sdk/cargo","RUSTC=/sdk/rustc",
 "RUSTC_BOOTSTRAP=1","CARGO_MANIFEST_DIR=/work","CARGO_MANIFEST_PATH=/work/Cargo.toml",
 "OUT_DIR=/out","TARGET="+abi.target,"HOST="+abi.target,"PROFILE=release"];
execute(compiler,fs,args,env,true);
const data=fs.readFile(output);
const wasm=await WebAssembly.compile(data);
const hosts=Object.create(null);
for(const {kind,module,name} of WebAssembly.Module.imports(wasm)){
  assert.equal(kind,'function');
  (hosts[module]??=Object.create(null))[name]=()=>{throw Error('Unexpected host call '+name)};
}
const {exports:call}=await WebAssembly.instantiate(wasm,hosts);
const readFixture=name=>execFileSync('git',['--no-replace-objects','-C',repo,'cat-file','blob',revision+':doc/consensus/vectors/'+name+'.json']);
const raw=readFixture('signed-transaction'), checks=readFixture('checkers');
const signed=JSON.parse(raw);
const bytes=h=>Buffer.from(h,'hex');
function load(input) {
  call.reset();
  for (const b of input) call.push_byte(b);
}
function result(n) {
  assert.ok(n>=0 && n<1048576);
  return Buffer.from(Array.from({length:n},(_,i)=>call.read_byte(i)));
}
const transactions=signed.transactions.map(t=>{
  const input=bytes(t.blockId+t.transaction);
  load(input);
  assert.deepEqual(result(call.prepare(t.namedBlock===null,0)),bytes(t.transaction+t.id+t.signedHash),t.name);
  load(input);
  assert.equal(call.prepare(t.namedBlock===null,1),-1,t.name);
  return t.name;
});
const envelopes=signed.signedTransaction.map(t=>{
  const input=bytes(t.packed);
  load(input);
  assert.deepEqual(result(call.repack()),input,t.name);
  return t.name;
});
const lists=JSON.parse(checks).cases.map(c=>{
  const packed=bytes(c.packed);
  load(packed);
  const n=call.checkers();
  if(c.outcome==='refused') assert.equal(n,-1,c.name);
  else {
    assert.equal(c.outcome,'accepted');
    assert.equal(n,c.entries.length*40);
    assert.deepEqual(result(n),packed,c.name);
  }
  return c.name;
});
assert.ok(lists.length && transactions.length && envelopes.length);
console.log(JSON.stringify({pin,revision,wasm:sha(data),signedVectors:sha(raw),checkerVectors:sha(checks),
  transactions,envelopes,lists,wrongBlockRejections:transactions.length},null,2));
