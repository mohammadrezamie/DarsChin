import {describe,it,expect} from 'vitest';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isVahedchiOperationalPhaseOne,isVahedchiCharacterReview} from '../src/brand/vahedchi-preview';
import {operationalPhaseOneEnvironment,finalizeOperationalPhaseOne} from '../scripts/build-operational-phase-one.mjs';
describe('phase-one release boundary',()=>{
 it('requires explicit real-service production mode without demo',()=>{
  for(const a of ['true','false',undefined])for(const b of ['true','false',undefined])for(const c of ['true','false',undefined])for(const prod of [true,false]){
   expect(isVahedchiOperationalPhaseOne(a,b,c,prod)).toBe(prod&&a!=='true'&&b==='true'&&c!=='true');
  }
  expect(isVahedchiCharacterReview('false','true','false','true')).toBe(false);
 });
 it('builds an explicit non-demo environment, without inherited Vite flags',()=>{
  const env=operationalPhaseOneEnvironment({VITE_STATIC_PREVIEW:'true',VITE_PUBLIC_DEMO:'true',VITE_VAHEDCHI_CHARACTER_REVIEW:'true',VITE_UNEXPECTED:'x',PATH:'/bin'});
  expect(env).toMatchObject({NODE_ENV:'production',VITE_STATIC_PREVIEW:'false',VITE_PUBLIC_DEMO:'false',VITE_VAHEDCHI_PHASE_ONE:'true',VITE_VAHEDCHI_CHARACTER_REVIEW:'false',PATH:'/bin'});
  expect(env).not.toHaveProperty('VITE_UNEXPECTED');
 });
 it('changes installed-app presentation without changing its identity or routes',()=>{
  const dir=mkdtempSync(join(tmpdir(),'vahedchi-phase-one-'));
  try{
   writeFileSync(join(dir,'index.html'),'<html lang="fa" dir="rtl"><title>درس‌چین</title><link href="/manifest.webmanifest"><link href="/app-icon.svg">');
   const manifest={id:'/',scope:'/',start_url:'/dashboard?tab=offerings',shortcuts:[{url:'/dashboard?tab=schedule'}]};
   writeFileSync(join(dir,'manifest.webmanifest'),JSON.stringify(manifest));writeFileSync(join(dir,'server.cjs'),'');writeFileSync(join(dir,'vahedchi-icon.svg'),'');
   finalizeOperationalPhaseOne(dir);
   expect(readFileSync(join(dir,'index.html'),'utf8')).toContain('data-design-system="vahedchi"');
   expect(JSON.parse(readFileSync(join(dir,'manifest.webmanifest'),'utf8'))).toMatchObject({...manifest,short_name:'واحدچی',icons:[{src:'/vahedchi-icon.svg'}]});
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});
