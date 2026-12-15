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
// Cargo historically permitted slash-delimited licenses. Preserve only a
// bounded list of known identifiers, never arbitrary slash-bearing strings
// (which could be local paths). This is evidence classification, not a legal
// interpretation or a comprehensive SPDX parser.
const legacyIdentifiers=new Set([
 'MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC','Zlib','Unlicense',
 'CC0-1.0','BSL-1.0','Unicode-3.0','Unicode-DFS-2016','MPL-2.0',
 'GPL-2.0','GPL-3.0','LGPL-2.1','LGPL-3.0','GPL-2.0+','GPL-3.0+',
 'LGPL-2.1+','LGPL-3.0+','GPL-2.0-only','GPL-3.0-only',
 'GPL-2.0-or-later','GPL-3.0-or-later','LGPL-2.1-only',
 'LGPL-2.1-or-later','LGPL-3.0-only','LGPL-3.0-or-later'
]);
export function classifyLicense(p){
 const raw=p.license;
 const licenseFileDeclared=typeof p.license_file==='string'&&p.license_file.trim().length>0;
 if(typeof raw==='string'&&raw.length<=300&&raw.trim().length>0){
  if(/^[A-Za-z0-9 .()+-]+$/.test(raw)){
   // Metadata transcription only. Do not equate this with a validated SPDX
   // expression or legally acceptable terms.
   return {license:raw,licenseKind:'declared-expression',licenseFileDeclared};
  }
  const parts=raw.split('/').map(s=>s.trim());
  if(parts.length>=2&&parts.length<=8&&parts.every(s=>legacyIdentifiers.has(s))){
   return {license:parts.join(' / '),licenseKind:'legacy-declaration',licenseFileDeclared};
  }
  return {license:null,licenseKind:'unsupported-declaration',licenseFileDeclared};
 }
 if(raw!==null&&raw!==undefined&&raw!==''){
  return {license:null,licenseKind:'unsupported-declaration',licenseFileDeclared};
 }
 return {license:null,licenseKind:licenseFileDeclared?'license-file-only':'missing-declaration',licenseFileDeclared};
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
  // Never emit paths, license file contents or unrecognized raw declarations.
  packages.push({...entry,...classifyLicense(p)});
 }
 // Cargo metadata can omit some locked but inactive/platform-only packages.
 // Record them explicitly and block automatic completeness rather than infer.
 const unobserved=[...locked.entries()].filter(([k])=>!seen.has(k)).map(([,v])=>v);
 packages.sort((a,b)=>(a.name+'@'+a.version).localeCompare(b.name+'@'+b.version,'en'));
 const ids=kind=>packages.filter(p=>p.licenseKind===kind).map(p=>p.name+'@'+p.version);
 const missing=packages.filter(p=>!p.license).map(p=>p.name+'@'+p.version);
 const legacyDeclarations=ids('legacy-declaration'),licenseFileOnly=ids('license-file-only');
 const unsupportedDeclarations=ids('unsupported-declaration'),missingDeclarations=ids('missing-declaration');
 // Completeness is only metadata coverage. File-only and unsupported values
 // remain explicit blockers; legacy strings are preserved for human review.
 return {schemaVersion:2,scope:'declared metadata only; independent manual license acceptance required',lockSha256:createHash('sha256').update(raw).digest('hex'),lockedPackages:locked.size,observedPackages:packages.length,metadataComplete:unobserved.length===0&&missing.length===0,manualLicenseAcceptanceRequired:true,missingLicense:missing,legacyDeclarations,licenseFileOnly,unsupportedDeclarations,missingDeclarations,unobserved,packages};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=dependencyInventory(JSON.parse(readFileSync(0,'utf8')),readFileSync(process.argv[2],'utf8'));
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
