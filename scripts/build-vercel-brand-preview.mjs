import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyProductCanvasMetadata } from '../src/brand/theme-palette-values.mjs';

export function isBrandDeployment(env) {
  return env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'design/living-student-brand-lab';
}

export function previewEnvironment(env) {
  // Do not forward arbitrary VITE_* configuration to the synthetic build.
  return { ...Object.fromEntries(Object.entries(env).filter(([key])=>!key.startsWith('VITE_'))),
    NODE_ENV:'production', VITE_STATIC_PREVIEW:'true', VITE_VAHEDCHI_LANDING_PREVIEW:'true', VITE_PASHO_COMPANION_PREVIEW:'true', VITE_VAHEDCHI_RESEARCH_LAB:'false',VITE_VAHEDCHI_CHARACTER_REVIEW:'false',VITE_VAHEDCHI_PRODUCT_DRAFT:'true' };
}

function main(){
  if(!isBrandDeployment(process.env)){
    execFileSync('npm',['run','build'],{stdio:'inherit'});
    return;
  }
  // This route is exclusively a synthetic frontend, not a server build.
  // Never publish the normal app build's server bundle, archive or manifest.
  const sha=process.env.VERCEL_GIT_COMMIT_SHA;
  if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Missing reviewed Git SHA for brand preview.');
  rmSync('dist',{recursive:true,force:true});
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--base=/'],{stdio:'inherit',env:previewEnvironment(process.env)});
  const html=applyProductCanvasMetadata(readFileSync('dist/index.html','utf8')).replace(/<link\b[^>]*rel="manifest"[^>]*>/g,'');
  writeFileSync('dist/index.html',html);
  rmSync('dist/manifest.webmanifest',{force:true});
  for(const name of readdirSync('dist')){
    if(name.endsWith('.zip')||name.endsWith('.cjs')||name.endsWith('.map'))rmSync('dist/'+name,{recursive:true,force:true});
  }
  if(!existsSync('dist/vahedchi-icon.svg')||existsSync('dist/server.cjs')||existsSync('dist/manifest.webmanifest'))throw Error('Brand preview output isolation failed.');
  writeFileSync('dist/vahedchi-preview.json',JSON.stringify({commit:sha,brand:'VAHEDCHI',synthetic:true,api:'disabled'})+'\n');
  console.log('VAHEDCHI isolated synthetic preview built for '+sha);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
