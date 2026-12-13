import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {buildMesh,pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {vachiSignatureWink} from '../src/brand/vachi-expression';
import {VahedchiHeroWeek} from '../src/pages/landing-sections/VahedchiHeroWeek';
describe('VACHI reference character finish and live timetable',()=>{
  it('uses a bounded smooth wink, asymmetric portrait and original swept tuft geometry',()=>{
    for(const time of [0,.76,1.44,2,8,Number.NaN,Number.POSITIVE_INFINITY,-1]){
      expect(vachiSignatureWink(time,false)).toBeCloseTo(1);
    }
    for(const time of [.93,1.27])expect(vachiSignatureWink(time,false)).toBeCloseTo(.57);
    for(const time of [1.1,9.1])expect(vachiSignatureWink(time,false)).toBeCloseTo(.14);
    for(const time of [0,1.1,8,100,Number.NaN])expect(vachiSignatureWink(time,true)).toBe(1);
    const pose=pashoHeroPose('welcome',2,true),part=(name:string)=>pose.find(p=>p.name===name)!;
    expect(part('eye-white1').scale[1]).toBeCloseTo(part('eye-white-1').scale[1]);
    expect(part('eye-white1').scale[1]).toBeGreaterThan(0.1);
    const animated=pashoHeroPose('welcome',1.1,false);
    const eye=(name:string)=>animated.find(p=>p.name===name)!.scale[1];
    expect(eye('eye-white1')).toBeLessThan(eye('eye-white-1')/4);
    expect(eye('eye-white-1')).toBeGreaterThan(0.1);
    const settled=pashoHeroPose('welcome',2,false);
    expect(settled.find(p=>p.name==='eye-white1')!.scale[1]).toBeCloseTo(settled.find(p=>p.name==='eye-white-1')!.scale[1]);
    expect(part('forelock0').mesh).toBe('swept-tuft');
    expect(part('tail').roll).toBeLessThan(0);
    expect(pose.some(p=>p.name==='tail-tip')).toBe(false);
    expect(part('signature-teeth').center[2]).toBeGreaterThan(part('signature-mouth').center[2]);
    for(const name of ['shoe-toecap1','shoe-accent1','signature-cheek-tuft1-0','eye-lid1'])expect(part(name)).toBeDefined();
    expect(pose).toEqual(pashoHeroPose('welcome',60,true));
    expect(pashoPose('welcome',2,true).find(p=>p.name==='forelock0')?.mesh).toBe('tuft');
    for(const quality of ['full','low'] as const){
      const mesh=buildMesh('swept-tuft',quality);
      expect(mesh.length%18).toBe(0);
      for(let i=0;i<mesh.length;i+=6)expect(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])).toBeCloseTo(1,4);
    }
  });
  it('derives timetable conflict, cells and counts from passed sample IDs',()=>{
    const empty=renderToStaticMarkup(<VahedchiHeroWeek selected={[]}/>);
    expect(empty).toContain('برنامه خالی');expect(empty).not.toContain('data-occupied="true"');
    const conflict=renderToStaticMarkup(<VahedchiHeroWeek selected={['math2','circuits']}/>);
    expect(conflict).toContain('data-conflict="true"');expect(conflict).toContain('data-overlap="true"');
    expect(conflict).toContain('۶ واحد');
    const clear=renderToStaticMarkup(<VahedchiHeroWeek selected={['math2','physics']}/>);
    expect(clear).toContain('data-conflict="false"');expect(clear).not.toContain('data-overlap="true"');
    expect(clear).toContain('بدون تداخل ساعت');
  });
});
