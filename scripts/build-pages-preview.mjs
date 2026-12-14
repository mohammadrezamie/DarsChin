import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyProductCanvasMetadata } from '../src/brand/theme-palette-values.mjs';

export const pagesBase='/DarsChin/';
export function pagesPreviewEnvironment(brand,env){
  if(brand!=='legacy'&&brand!=='vahedchi')throw Error('Unknown Pages preview brand.');
  return {...Object.fromEntries(Object.entries(env).filter(([key])=>!key.startsWith('VITE_'))),
    NODE_ENV:'production',VITE_STATIC_PREVIEW:'true',
    VITE_VAHEDCHI_LANDING_PREVIEW:brand==='vahedchi'?'true':'false',
    VITE_PASHO_COMPANION_PREVIEW:brand==='vahedchi'?'true':'false',VITE_VAHEDCHI_RESEARCH_LAB:'false',VITE_VAHEDCHI_CHARACTER_REVIEW:'false',VITE_VAHEDCHI_PRODUCT_DRAFT:brand==='vahedchi'?'true':'false'};
}
const rootEntries=new Set(['index.html','app-icon.svg','vahedchi-icon.svg','manifest.webmanifest','assets','art','.nojekyll']);
const blocked=/(?:^\.env|\.(?:map|pem|key|p12|pfx|db|sqlite3?|zip|cjs|bak|backup|dump|json|log|csv|xlsx?)$)/i;
export function validatePagesOutput(directory){
  for(const name of readdirSync(directory))if(!rootEntries.has(name))throw Error('Unexpected public output: '+name);
  function visit(folder){
    for(const entry of readdirSync(folder,{withFileTypes:true})){
      const path=join(folder,entry.name);
      if(entry.isSymbolicLink()||blocked.test(entry.name))throw Error('Forbidden public output: '+entry.name);
      if(entry.isDirectory())visit(path);
      else if(!entry.isFile())throw Error('Unexpected filesystem entry: '+entry.name);
    }
  }
  visit(directory);
}
export function finalizePagesPreview(directory,brand,source){
  pagesPreviewEnvironment(brand,{});
  if(source!==null&&!/^[a-f0-9]{40}$/.test(source))throw Error('Invalid Pages source revision.');
  const at=name=>join(directory,name);
  // Drop only the known public extension copies; this static preview never
  // advertises an installable extension or contains a server bundle.
  rmSync(at('extension'),{recursive:true,force:true});
  rmSync(at('darschyn-extension-v1.zip'),{force:true});
  validatePagesOutput(directory);
  if(!lstatSync(at('assets')).isDirectory())throw Error('Missing asset directory.');
  const icon=brand==='vahedchi'?'vahedchi-icon.svg':'app-icon.svg';
  if(!lstatSync(at(icon)).isFile())throw Error('Missing preview icon.');
  let html=readFileSync(at('index.html'),'utf8')
    .replace('href="/manifest.webmanifest"','href="'+pagesBase+'manifest.webmanifest"')
    .replace('href="/app-icon.svg"','href="'+pagesBase+'app-icon.svg"');
  if(!html.includes(pagesBase+'assets/'))throw Error('Static preview path validation failed.');
  if(brand==='vahedchi'){
    html=applyProductCanvasMetadata(html).replace(/<link\b[^>]*rel="manifest"[^>]*>/g,'')
      .replace(/href="(?:\/DarsChin\/|\/)app-icon\.svg"/g,'href="'+pagesBase+icon+'"');
    rmSync(at('manifest.webmanifest'),{force:true});
    if(!html.includes(pagesBase+icon)||/rel="manifest"/.test(html))throw Error('Brand preview metadata isolation failed.');
  }else{
    if(!html.includes(pagesBase+'manifest.webmanifest'))throw Error('Legacy preview manifest path validation failed.');
    const manifest=JSON.parse(readFileSync(at('manifest.webmanifest'),'utf8'));
    manifest.id=pagesBase;manifest.scope=pagesBase;manifest.start_url=pagesBase+'#/demo/student';
    manifest.icons=(manifest.icons??[]).map(icon=>({...icon,src:pagesBase+String(icon.src).replace(/^\//,'')}));
    manifest.shortcuts=[];
    writeFileSync(at('manifest.webmanifest'),JSON.stringify(manifest,null,2)+'\n');
  }
  writeFileSync(at('index.html'),html);
  writeFileSync(at('.nojekyll'),'');
  // A local archive/dirty checkout cannot honestly claim an exact source SHA.
  writeFileSync(at('preview-version.json'),JSON.stringify({brand,source,synthetic:true,api:'disabled'})+'\n');
}
function sourceRevision(){
  try{
    if(execFileSync('git',['status','--porcelain','--untracked-files=normal'],{encoding:'utf8'}).trim())return null;
    const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    return /^[a-f0-9]{40}$/.test(sha)?sha:null;
  }catch{return null;}
}
export function buildPagesPreview({brand='legacy',output='dist',env=process.env}={}){
  const buildEnv=pagesPreviewEnvironment(brand,env);
  // Vite reads dotenv files itself, independently of process environment.
  // Public synthetic builds must run in a clean checkout, not a local
  // production-configured directory.
  for(const name of ['.env','.env.local','.env.production','.env.production.local'])if(existsSync(name))throw Error('Remove private dotenv files from the synthetic build checkout.');
  const source=sourceRevision();
  if(env.GITHUB_ACTIONS==='true'&&source===null)throw Error('Pages CI requires a clean source revision.');
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--base='+pagesBase,'--outDir',output,'--emptyOutDir'],{stdio:'inherit',env:buildEnv});
  finalizePagesPreview(output,brand,source);
  console.log('Built isolated '+brand+' preview for GitHub Pages.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))buildPagesPreview({brand:process.env.PAGES_PREVIEW_BRAND??'legacy'});
