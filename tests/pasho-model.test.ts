import { describe, expect, it } from 'vitest';
import { buildMesh, pashoPose } from '../src/brand/pasho-model';
import { clampGaze, pashoActivity } from '../src/brand/pasho-life';
describe('procedural Pasho 3D model',()=>{
  it('creates finite interleaved position/normal triangles with actual depth',()=>{
    for(const kind of ['sphere','cone'] as const){
      const mesh=buildMesh(kind);
      expect(mesh.length%18).toBe(0);
      expect(mesh.length).toBeGreaterThan(100);
      expect(Array.from(mesh).every(Number.isFinite)).toBe(true);
      const z=Array.from(mesh).filter((_,i)=>i%6===2);
      expect(Math.min(...z)).toBeLessThan(-0.9);expect(Math.max(...z)).toBeGreaterThan(0.9);
    }
  });
  it('retains the original character accessories and adds a study action',()=>{
    const pose=pashoPose('thinking',1);
    for(const name of ['head','backpack','tail','ear1','headphone1','notebook'])expect(pose.some(p=>p.name===name)).toBe(true);
    expect(pose.every(p=>p.scale.every(v=>v>0)&&p.center.every(Number.isFinite))).toBe(true);
    expect(pashoPose('welcome',1).some(p=>p.name==='notebook')).toBe(false);
  });
  it('moves during arrival and waving but is deterministic with reduced motion',()=>{
    expect(pashoPose('welcome',0.2)).not.toEqual(pashoPose('welcome',0.6));
    expect(pashoPose('welcome',0.2,true)).toEqual(pashoPose('welcome',8,true));
    expect(pashoPose('idle',0.2,true)).toEqual(pashoPose('idle',8,true));
  });
});

describe('Pasho independent campus life',()=>{
  it('cycles decorative props while the manager stays quiet',()=>{
    expect(pashoActivity('welcome',0.2)).toBe('arrival');
    expect(pashoActivity('welcome',2)).toBe('wave');
    expect(pashoActivity('welcome',5)).toBe('study');
    expect(pashoActivity('welcome',18)).toBe('coffee');
    expect(pashoActivity('welcome',24)).toBe('laptop');
    expect(pashoActivity('welcome',33)).toBe('rest');
    expect(pashoActivity('idle',35)).toBe('idle');
    expect(pashoActivity('thinking',35,true)).toBe('study');
    expect(pashoPose('welcome',18).some(p=>p.name==='coffee-cup')).toBe(true);
    expect(pashoPose('welcome',24).some(p=>p.name==='laptop-screen')).toBe(true);
  });
  it('clamps local gaze and ignores it for reduced motion',()=>{
    expect(clampGaze(99,NaN)).toEqual([1,0]);
    const eye=(g:readonly[number,number])=>pashoPose('welcome',2,false,g).find(p=>p.name==='eye1')?.center;
    expect(eye([-1,0])).not.toEqual(eye([1,0]));
    expect(pashoPose('welcome',2,true,[-1,0])).toEqual(pashoPose('welcome',2,true,[1,0]));
  });
});

describe('contextual 3D guidance actions',()=>{
  it('uses a distinct pointing and inspection action, with stable reduced-motion pose',()=>{
    expect(pashoActivity('guide',2)).toBe('point');
    expect(pashoActivity('review',2)).toBe('inspect');
    expect(pashoPose('guide',2).some(p=>p.name==='point-finger')).toBe(true);
    expect(pashoPose('review',2).some(p=>p.name==='review-card')).toBe(true);
    expect(pashoPose('review',1,true)).toEqual(pashoPose('review',30,true));
  });
});
