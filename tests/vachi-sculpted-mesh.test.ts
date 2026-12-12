import {describe,it,expect} from 'vitest';
import {buildMesh,meshKinds,pashoPose} from '../src/brand/pasho-model';
import {rotateAroundSpatialAnchor} from '../src/brand/vachi-spatial';
import {normalizeOrbit,orbitFromDrag} from '../src/brand/vachi-orbit';
describe('VACHI sculpted mesh and interaction',()=>{
  it('creates bounded, finite 3D vertex/normal buffers at both detail levels',()=>{
    for(const kind of meshKinds){
      const full=buildMesh(kind),low=buildMesh(kind,'low');
      expect(full.length%18).toBe(0);expect(low.length%18).toBe(0);
      expect(low.length).toBeLessThan(full.length);
      expect(full.length).toBeLessThan(30000);
      for(let i=0;i<full.length;i+=6){
        expect(Math.hypot(full[i+3],full[i+4],full[i+5])).toBeCloseTo(1,4);
        expect(Array.from(full.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
      }
    }
  });
  it('uses custom shapes for silhouette and props, preserving the attached layers',()=>{
    const pose=pashoPose('thinking',2);
    for(const [name,kind] of [['ear1','ear'],['forelock0','tuft'],['tail','tail'],['notebook','box'],['band0','arch']])expect(pose.find(p=>p.name===name)?.mesh).toBe(kind);
    expect(pose.filter(p=>p.name.startsWith('band'))).toHaveLength(1);
    const moving=pashoPose('welcome',1.4);
    for(const [a,b] of [['tail','tail-tip'],['ear1','inner-ear1']])expect(moving.find(x=>x.name===a)?.pitch).toBe(moving.find(x=>x.name===b)?.pitch);
    expect(rotateAroundSpatialAnchor([1,3,3],[1,2,3],Math.PI/2,0)[2]).toBeCloseTo(4);
  });
  it('bounds local orbit drag and handles malformed input',()=>{
    expect(orbitFromDrag(0,100,200)).toBeCloseTo(Math.PI/2);
    expect(orbitFromDrag(.2,NaN,0)).toBeCloseTo(.2);
    expect(normalizeOrbit(10000)).toBeGreaterThanOrEqual(-Math.PI);
    expect(normalizeOrbit(10000)).toBeLessThan(Math.PI);
    expect(normalizeOrbit(NaN)).toBe(.2);
  });
});
