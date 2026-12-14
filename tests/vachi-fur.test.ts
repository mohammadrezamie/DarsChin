import {describe,it,expect} from 'vitest';
import {buildVachiFur,vachiFurAnchors,vachiTailVertex,withVachiFur,VACHI_FUR_SAMPLE_LIMIT} from '../src/brand/vachi-fur';
import {buildMesh,pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {withVachiFace} from '../src/brand/vachi-face';
import {indexVachiMesh} from '../src/brand/vachi-indexed-mesh';
import {vachiCoatMode} from '../src/brand/vachi-coat';
import {surfaceFor} from '../src/brand/vachi-spatial';
import {readFileSync} from 'node:fs';
describe('VACHI surface-attached geometric groom',()=>{
  it('creates bounded deterministic closed clump geometry with shared vertices and unit normals',()=>{
    for(const kind of ['tail-fur','face-fur'] as const)for(const quality of ['full','low'] as const){
      const anchors=vachiFurAnchors(kind,quality),mesh=buildVachiFur(kind,quality);
      expect(anchors.length).toBeGreaterThan(0);
      expect(anchors.length).toBeLessThanOrEqual(VACHI_FUR_SAMPLE_LIMIT[quality][kind]);
      expect(mesh.length).toBe(anchors.length*72);expect(mesh.length).toBeLessThan(30000);
      expect(mesh).toEqual(buildMesh(kind,quality));expect(mesh).toEqual(buildVachiFur(kind,quality));
      const indexed=indexVachiMesh(mesh);
      expect(indexed.vertices.length).toBeLessThanOrEqual(anchors.length*24);
      expect(indexed.indices.length).toBe(anchors.length*12);
      for(let i=0;i<mesh.length;i+=6){
        expect(Array.from(mesh.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
        expect(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])).toBeCloseTo(1,5);
      }
      for(const a of anchors){
        expect(Math.hypot(...a.normal)).toBeCloseTo(1,6);
        expect(Math.hypot(...a.flow)).toBeCloseTo(1,6);
        expect(a.flow.reduce((n,v,i)=>n+v*a.normal[i],0)).toBeCloseTo(0,6);
        if(kind==='face-fur')expect(Math.abs(a.point[0])).toBeGreaterThan(.30);
      }
    }
    for(const kind of ['tail-fur','face-fur'] as const)expect(buildMesh(kind,'low').length).toBeLessThan(buildMesh(kind).length);
  });
  it('keeps tail endpoints and lifts the middle profile',()=>{
    expect(vachiTailVertex(1,0,0).p).toEqual([1,0,0]);
    expect(vachiTailVertex(-1,0,0).p).toEqual([-1,0,0]);
    expect(vachiTailVertex(0,0,1).p[1]).toBeCloseTo(.35);
    expect(vachiTailVertex(0,1,0).p[1]).toBeGreaterThan(1.4);
  });
  it('attaches both meshes to solved parent frames while preserving the original pose and ordinary companion',()=>{
    for(const time of [0,.5,1.3,4,5.15,8,12]){
      const pose=pashoHeroPose('welcome',time),base=withVachiFace(pose,true),render=withVachiFur(base,true);
      expect(render.length).toBe(base.length+2);
      for(const [name,overlay,mesh] of [['tail','tail-fur','tail-fur'],['head','head-fur','face-fur']]){
        const original=base.find(p=>p.name===name)!;
        expect(render.find(p=>p.name===overlay)).toEqual({...original,name:overlay,mesh});
        expect(render.find(p=>p.name===name)).toBe(original);
        expect(vachiCoatMode(overlay,true)).toBe(vachiCoatMode(name,true));
        expect(vachiCoatMode(overlay,false)).toBe(0);
        expect(surfaceFor(overlay)).toBe('fur');
      }
      const ordinary=pashoPose('welcome',time);expect(withVachiFur(ordinary,false)).toBe(ordinary);
      expect(pose.some(p=>p.name==='head-fur')).toBe(false);
    }
  });
  it('uses the same actual indexed drawing paths rather than a static image',()=>{
    for(const file of ['src/brand/pasho-renderer.ts','src/brand/pasho-software-renderer.ts']){
      const source=readFileSync(file,'utf8');
      expect(source).toContain('withVachiFur(withVachiFace(withVachiGarments');
      expect(source).toContain('indexVachiMesh(buildMesh');
    }
  });
});

it('lifts the outer tail sweep while preserving both endpoints and the center profile',()=>{
 const tipSide=vachiTailVertex(-.5,0,Math.sqrt(.75)),rootSide=vachiTailVertex(.5,0,Math.sqrt(.75));
 expect(tipSide.p[1]-rootSide.p[1]).toBeGreaterThan(.18);
 expect(Math.hypot(...tipSide.n)).toBeCloseTo(1,8);
 expect(vachiTailVertex(1,0,0).p).toEqual([1,0,0]);
 expect(vachiTailVertex(-1,0,0).p).toEqual([-1,0,0]);
});
