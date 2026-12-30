// Read-only acceptance probe for a release directory or a raw worker module.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [pin,location]=process.argv.slice(2);
const expected=({baseline:19,psinet:43,claims:43})[pin];
assert(typeof expected==='number'&&location&&process.argv.length===4,
       'Usage: node check-claim.mjs baseline|psinet|claims RELEASE_OR_WORKER');
const file=location.endsWith('.wasm')?location:join(location,'site/claim.wasm');
const data=await readFile(file);
const module=await WebAssembly.compile(data);
const imports=Object.create(null);
for(const {name,kind,module:space}of WebAssembly.Module.imports(module)){
  assert.equal(kind,'function');
  (imports[space]??=Object.create(null))[name]=()=>{ throw Error('Guest attempted host call '+name); };
}
const {exports:worker}=await WebAssembly.instantiate(module,imports);
for(const input of [29,153]){
  assert.equal(worker.claim_size(input),expected);
  const bytes=new Uint8Array(expected);
  bytes[0]=bytes[expected-7]=expected-7;
  bytes.set([input,0x50,0x53],expected-3);
  for(let i=0;i<expected;i++)assert.equal(worker.claim_byte(input,i),bytes[i]);
}
console.log(JSON.stringify({platform:pin,claimBytes:expected,tests:2,wasmBytes:data.length,
  sha256:createHash('sha256').update(data).digest('hex')}));
