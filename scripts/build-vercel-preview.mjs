import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/** Root-hosted synthetic frontend only. Never invoke the Express production build. */
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--base=/','--emptyOutDir'],{
  stdio:'inherit',
  env:{...process.env,VITE_STATIC_PREVIEW:'false',VITE_FRONTEND_ONLY_PREVIEW:'true',VITE_PUBLIC_DEMO:'true'},
});
const manifestPath='dist/manifest.webmanifest';
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
manifest.start_url='/demo/student';
manifest.shortcuts=[];
writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
const index=readFileSync('dist/index.html','utf8');
if(!index.includes('/assets/')||!index.includes('href="/manifest.webmanifest"'))throw Error('Root preview asset path mismatch.');
// Check actual output rather than trusting a build command. Do not print file contents.
function audit(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    if(entry.isSymbolicLink()||/^\.env(?:\.|$)/i.test(entry.name)||/^(?:server\.(?:cjs|js|mjs)(?:\.map)?|darschyn-db\.json|data|deploy|server|credentials\.json)$/i.test(entry.name)||/\.(?:pem|p12|pfx|sqlite3?|db|bak)$/i.test(entry.name))throw Error('Non-frontend output rejected.');
    if(entry.isDirectory())audit(path.join(dir,entry.name));
  }
}
audit('dist');
console.log('Built isolated root preview; no Express runtime or private data accepted.');
