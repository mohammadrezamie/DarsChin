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
   writeFileSync(join(dir,'index.html'),'<html lang="fa" dir="rtl"><title>درس‌چین</title><meta name="theme-color" content="#f5f7fa" data-dark="#171c24"><link href="/manifest.webmanifest"><link href="/app-icon.svg">');
   const manifest={id:'/',scope:'/',start_url:'/dashboard?tab=offerings',shortcuts:[{url:'/dashboard?tab=schedule'}]};
   writeFileSync(join(dir,'manifest.webmanifest'),JSON.stringify(manifest));writeFileSync(join(dir,'server.cjs'),'');writeFileSync(join(dir,'vahedchi-icon.svg'),'');
   finalizeOperationalPhaseOne(dir);
   expect(readFileSync(join(dir,'index.html'),'utf8')).toContain('data-design-system="vahedchi"');
   expect(readFileSync(join(dir,'index.html'),'utf8')).toContain('name="theme-color" content="#f3f8fa" data-dark="#101b2c"');
   expect(JSON.parse(readFileSync(join(dir,'manifest.webmanifest'),'utf8'))).toMatchObject({background_color:'#f3f8fa',theme_color:'#006963'});
   expect(JSON.parse(readFileSync(join(dir,'manifest.webmanifest'),'utf8'))).toMatchObject({...manifest,short_name:'واحدچی',icons:[{src:'/vahedchi-icon.svg'}]});
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});


import {pashoProductPose} from '../src/brand/pasho-model';
import {VACHI_DECK_Y} from '../src/brand/vachi-stage';
it('keeps the same portrait body, accessories and ground contact across product cues',()=>{
 const reference=pashoProductPose('welcome',0,true);
 for(const cue of ['thinking','review','guide','celebrate','idle'] as const){
  const pose=pashoProductPose(cue,0,true);
  expect(pose.map(p=>[p.name,p.mesh])).toEqual(reference.map(p=>[p.name,p.mesh]));
  expect(pose.find(p=>p.name==='head')?.scale).toEqual(reference.find(p=>p.name==='head')?.scale);
  for(const side of [-1,1]){const sole=pose.find(p=>p.name==='shoe-sole'+side)!;expect(sole.center[1]-sole.scale[1]).toBeCloseTo(VACHI_DECK_Y,7);}
  expect(pose).toEqual(pashoProductPose(cue,100,true));
 }
 expect(pashoProductPose('review',0,true).find(p=>p.name==='signature-mouth')?.scale[1]).toBeLessThan(reference.find(p=>p.name==='signature-mouth')!.scale[1]);
});

import {operationalDemoModules} from '../scripts/operational-browser-boundary.mjs';
it('rejects fixture modules even when hidden inside an ordinary executable chunk',()=>{
 const modules={
  '/work/darschin/src/demo/mock-api.ts?module':{},
  '/work/darschin/src/pages/AdminDemoWorkspace.tsx':{},
  '/work/darschin/src/components/DepartmentPlanningDemo.tsx':{},
  '/work/darschin/src/components/CohortAllocationDemo.tsx':{},
  '/work/darschin/src/components/DepartmentPlanningPreview.tsx':{},
  '/work/darschin/src/brand/VachiProductPortrait.tsx':{},
  '/work/darschin/src/pages/auth/Login.tsx':{},
  '/work/vendor/src/demo/mock-api.ts':{},
  '/work/darschin/src/demo/course-planner.ts':{},
  '/work/darschin/src/demo/vahedchi-plan-studio.ts':{},
 };
 expect(operationalDemoModules([{type:'chunk',fileName:'index.js',modules},{type:'asset',fileName:'manifest.webmanifest'}],'/work/darschin')).toEqual([
  'src/components/CohortAllocationDemo.tsx','src/components/DepartmentPlanningDemo.tsx','src/demo/mock-api.ts','src/pages/AdminDemoWorkspace.tsx',
 ]);
 expect(operationalDemoModules([{type:'chunk',modules:{'C:\\work\\darschin\\src\\demo\\mock-api.ts':{}}}],'C:\\work\\darschin')).toEqual(['src/demo/mock-api.ts']);
});
