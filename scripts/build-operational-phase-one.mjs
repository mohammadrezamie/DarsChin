import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {applyProductCanvasMetadata,vahedchiProductCanvas} from '../src/brand/theme-palette-values.mjs';
/** Build the real server/client, not a static preview. No new runtime config. */
export function operationalPhaseOneEnvironment(env){
 return {...Object.fromEntries(Object.entries(env).filter(([key])=>!key.startsWith('VITE_'))),
  NODE_ENV:'production',VITE_STATIC_PREVIEW:'false',VITE_PUBLIC_DEMO:'false',
  VITE_VAHEDCHI_PHASE_ONE:'true',VITE_VAHEDCHI_LANDING_PREVIEW:'false',
  VITE_VAHEDCHI_RESEARCH_LAB:'false',VITE_VAHEDCHI_CHARACTER_REVIEW:'false',VITE_VAHEDCHI_PRODUCT_DRAFT:'false',
  VITE_PASHO_COMPANION_PREVIEW:'false',VITE_TERMPA_COMPANION_PREVIEW:'false'};
}
export function finalizeOperationalPhaseOne(directory){
 const file=name=>join(directory,name);
 if(!existsSync(file('server.cjs'))||!existsSync(file('vahedchi-icon.svg')))throw Error('Missing operational release components.');
 const original=readFileSync(file('index.html'),'utf8');
 if(!original.includes('href="/manifest.webmanifest"')||!original.includes('href="/app-icon.svg"'))throw Error('Unexpected operational metadata.');
 const html=applyProductCanvasMetadata(original).replaceAll('درس‌چین','واحدچی').replace('href="/app-icon.svg"','href="/vahedchi-icon.svg"')
  .replace('<html lang="fa" dir="rtl">','<html lang="fa" dir="rtl" data-design-system="vahedchi">');
 const manifest=JSON.parse(readFileSync(file('manifest.webmanifest'),'utf8'));
 if(manifest.id!=='/'||manifest.scope!=='/'||typeof manifest.start_url!=='string'||!manifest.start_url.startsWith('/dashboard?'))throw Error('Unexpected installed-app identity.');
 const next={...manifest,name:'واحدچی | دستیار انتخاب واحد',short_name:'واحدچی',
  background_color:vahedchiProductCanvas.light,theme_color:vahedchiProductCanvas.accent,
  icons:[{src:'/vahedchi-icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]};
 writeFileSync(file('index.html'),html);
 writeFileSync(file('manifest.webmanifest'),JSON.stringify(next,null,2)+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 execFileSync('npm',['run','build'],{stdio:'inherit',env:operationalPhaseOneEnvironment(process.env)});
 finalizeOperationalPhaseOne('dist');
 console.log('Built VAHEDCHI operational phase-one bundle; deployment is a separate action.');
}
