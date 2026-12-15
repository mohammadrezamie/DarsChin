import {describe,it,expect} from 'vitest';
import {pashoProductPose,pashoPose,pashoHeroPose} from '../src/brand/pasho-model';
import {withVachiFace,vachiFaceFrontDepth} from '../src/brand/vachi-face';
import {vachiFacialArcIndices,vachiScleraDepth} from '../src/brand/vachi-facial-arc';
import {rotateModelPoint} from '../src/brand/vachi-spatial';
import {readFileSync} from 'node:fs';
describe('VACHI surface-following optical contours',()=>{
 it('uses four small closed, shared-index ribbons in the solved head frame',()=>{
  for(const mood of ['welcome','idle','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,1.1,4]){
   const pose=pashoProductPose(mood,t,false,[.6,-.4]),draw=withVachiFace(pose,true),head=pose.find(p=>p.name==='head')!;
   const arcs=draw.filter(p=>p.geometry?.indices===vachiFacialArcIndices());
   expect(arcs).toHaveLength(4);
   for(const p of arcs){
    const m=p.geometry!;
    expect(p.center).toEqual(head.center);expect(p.roll).toBe(head.roll);
    expect(m.indices).toBe(vachiFacialArcIndices());
    expect(m.vertices.length/6).toBe(80);
    expect(Math.max(...m.indices)).toBeLessThan(80);
    const eyePart=pose.find(e=>e.name===p.name.replace('eye-lid','eye-white'));
    const eye=p.name.startsWith('eye-lid')&&eyePart?{center:rotateModelPoint(eyePart.center.map((v,i)=>v-head.center[i]) as [number,number,number],0,-head.roll),roll:eyePart.roll-head.roll,scale:eyePart.scale}:undefined;
    for(let i=0;i<m.vertices.length;i+=6){
     const [x,y,z,nx,ny,nz]=m.vertices.subarray(i,i+6);
     expect([x,y,z,nx,ny,nz].every(Number.isFinite)).toBe(true);
     expect(Math.hypot(nx,ny,nz)).toBeCloseTo(1,5);
     const skin=head.scale[2]*vachiFaceFrontDepth(x/head.scale[0],y/head.scale[1]),surface=eye?Math.max(skin,vachiScleraDepth(eye,x,y,skin)):skin;
     expect(Math.abs(z-surface)).toBeLessThan(.012);
    }
   }
  }
  const ordinary=pashoPose('welcome',2);expect(withVachiFace(ordinary,false)).toBe(ordinary);
 });
 it('keeps the fixed contour topology closed and independent from garment indices',()=>{
  const indices=vachiFacialArcIndices(),edges=new Map<string,number>();
  for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
   const a=indices[i+k],b=indices[i+(k+1)%3],key=Math.min(a,b)+':'+Math.max(a,b);
   edges.set(key,(edges.get(key)??0)+1);
  }
  expect([...edges.values()].every(n=>n===2)).toBe(true);
  expect(withVachiFace(pashoHeroPose('welcome',0,true),true)).toEqual(withVachiFace(pashoHeroPose('welcome',99,true),true));
  const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8');
  expect(gpu).toContain('part.geometry.indices===vachiFacialArcIndices()?facialElements:garmentElements');
  expect(cpu).toContain('p.geometry??meshes.get(p.mesh)');
 });
});
