// Public dependency metadata only. Never publish raw cargo metadata,
// environment, local paths, private repositories or registry credentials.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const registry='registry+https://github.com/rust-lang/crates.io-index';
const local='vahedchi-student-plan-research';
const namePattern=/^[A-Za-z0-9_-]+$/;
const versionPattern=/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.+-]+)?$/;
function requireValue(ok){if(!ok)throw Error('Unexpected dependency metadata; manual review required');}
// Restricted parser for the current generated Cargo lock format, not a
// generic TOML parser. Any unsupported package identity fails closed.
export function lockInventory(raw){
 requireValue(typeof raw==='string'&&/^version = 4$/m.test(raw));
 const rows=raw.split(/^\[\[package\]\]\s*$/m).slice(1);
 requireValue(rows.length>0);
 const result=new Map();
 for(const row of rows){
  const read=(key)=>{const matches=[...row.matchAll(new RegExp('^'+key+' = "([^"\\r\\n]+)"$','gm'))];requireValue(matches.length<=1);return matches[0]?.[1];};
  const name=read('name'),version=read('version'),source=read('source'),checksum=read('checksum');
  requireValue(namePattern.test(name||'')&&versionPattern.test(version||''));
  requireValue(source===registry&&/^[a-f0-9]{64}$/.test(checksum||'')||source===undefined&&name===local&&checksum===undefined);
  const key=name+'@'+version;
  requireValue(!result.has(key));result.set(key,{name,version,source:source?'crates.io':'local-research-package',checksum:checksum??null});
 }
 requireValue([...result.values()].filter(x=>x.source==='local-research-package').length===1);
 return result;
}
export function dependencyInventory(metadata,raw){
 const locked=lockInventory(raw);
 requireValue(metadata&&Array.isArray(metadata.packages)&&metadata.packages.length>0);
 const seen=new Set(),packages=[];
 for(const p of metadata.packages){
  requireValue(p&&namePattern.test(p.name||'')&&versionPattern.test(p.version||''));
  const key=p.name+'@'+p.version,entry=locked.get(key);
  requireValue(entry&&!seen.has(key));
  requireValue(p.source===registry&&entry.source==='crates.io'||p.source===null&&entry.source==='local-research-package');
  seen.add(key);
  // Only short SPDX-like declarations leave the runner. A license file path
  // is deliberately never emitted. Missing/complex expressions require review.
  const license=typeof p.license==='string'&&p.license.length<=300&&/^[A-Za-z0-9 .()+-]+$/.test(p.license)?p.license:null;
  packages.push({...entry,license});
 }
 // Cargo metadata can omit some locked but inactive/platform-only packages.
 // Record them explicitly and block automatic completeness rather than infer.
 const unobserved=[...locked.entries()].filter(([k])=>!seen.has(k)).map(([,v])=>v);
 packages.sort((a,b)=>(a.name+'@'+a.version).localeCompare(b.name+'@'+b.version,'en'));
 const missing=packages.filter(p=>!p.license).map(p=>p.name+'@'+p.version);
 return {schemaVersion:1,scope:'declared metadata only; independent manual license acceptance required',lockSha256:createHash('sha256').update(raw).digest('hex'),lockedPackages:locked.size,observedPackages:packages.length,metadataComplete:unobserved.length===0&&missing.length===0,missingLicense:missing,unobserved,packages};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=dependencyInventory(JSON.parse(readFileSync(0,'utf8')),readFileSync(process.argv[2],'utf8'));
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
