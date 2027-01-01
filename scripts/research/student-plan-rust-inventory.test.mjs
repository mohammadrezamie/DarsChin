import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {lockInventory,dependencyInventory} from './student-plan-rust-inventory.mjs';
const local='vahedchi-student-plan-research',registry='registry+https://github.com/rust-lang/crates.io-index';
const lock='version = 4\n\n[[package]]\nname = "'+local+'"\nversion = "0.1.0"\n\n[[package]]\nname = "example-dep"\nversion = "1.2.3"\nsource = "'+registry+'"\nchecksum = "'+'a'.repeat(64)+'"\n';
const metadata=()=>({packages:[{name:local,version:'0.1.0',source:null,license:'MIT',manifest_path:'/private/path',id:'secret-marker'},{name:'example-dep',version:'1.2.3',source:registry,license:'MIT OR Apache-2.0',manifest_path:'/private/path'}],workspace_root:'/private/path'});
test('complete exact-lock inventory emits only public package facts',()=>{
 const r=dependencyInventory(metadata(),lock);
 assert.equal(r.metadataComplete,true);assert.equal(r.lockedPackages,2);assert.equal(r.observedPackages,2);
 assert.match(r.lockSha256,/^[a-f0-9]{64}$/);assert.equal(r.packages.find(p=>p.name==='example-dep').checksum,'a'.repeat(64));
 assert.ok(!JSON.stringify(r).includes('/private/path'));assert.ok(!JSON.stringify(r).includes('secret-marker'));
});
test('unobserved package and missing or unsafe license are explicit blockers',()=>{
 const m=metadata();m.packages.pop();m.packages[0].license='/private/license';
 const r=dependencyInventory(m,lock);assert.equal(r.metadataComplete,false);assert.equal(r.unobserved.length,1);assert.deepEqual(r.missingLicense,[local+'@0.1.0']);
 assert.ok(!JSON.stringify(r).includes('/private/license'));
});
test('unexpected source, checksum, duplicate and foreign metadata fail closed',()=>{
 for(const bad of [lock.replace(registry,'git+https://example.invalid/private'),lock.replace('a'.repeat(64),'bad'),lock+lock.slice(lock.indexOf('[[package]]'))])assert.throws(()=>lockInventory(bad));
 const duplicate=metadata();duplicate.packages.push(duplicate.packages[0]);assert.throws(()=>dependencyInventory(duplicate,lock));
 const foreign=metadata();foreign.packages[1].version='1.2.4';assert.throws(()=>dependencyInventory(foreign,lock));
 const source=metadata();source.packages[1].source='git+https://example.invalid/private';assert.throws(()=>dependencyInventory(source,lock));
});
test('actual committed lock has only reviewed registry and local package identities',()=>{
 const raw=readFileSync(new URL('../../research/laravel-student-plan/Cargo.lock',import.meta.url),'utf8');
 const locked=lockInventory(raw);
 assert.equal(locked.size,369);assert.equal([...locked.values()].filter(x=>x.source==='local-research-package').length,1);
});
