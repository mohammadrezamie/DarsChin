import { describe, expect, it } from 'vitest';
import { buildMesh, pashoPose } from '../src/brand/pasho-model';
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
