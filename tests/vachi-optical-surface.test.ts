import {describe,it,expect} from 'vitest';
import {pashoProductPose,pashoPose,pashoHeroPose} from '../src/brand/pasho-model';
import {withVachiFace,vachiFaceFrontDepth} from '../src/brand/vachi-face';
import {vachiOpticalFrame,vachiOpticalIndices,vachiOpticalRank,vachiEyeAperture,vachiScleraDepth,vachiOpticalDepth} from '../src/brand/vachi-optical-surface';
import {rotateModelPoint} from '../src/brand/vachi-spatial';
import {readFileSync} from 'node:fs';
describe('VACHI skull-following optical surfaces',()=>{
 it('joins the aperture edge continuously and limits all lens layers above the skin',()=>{
  const pose=pashoHeroPose('welcome',0,true),head=pose.find(p=>p.name==='head')!,eye=vachiOpticalFrame(pose.find(p=>p.name==='eye-white1')!,head);
  for(const sign of [-1,1]){
   const pt=(u:number)=>{const d=rotateModelPoint([sign*u*eye.scale[0],0,0],0,eye.roll);return [d[0]+eye.center[0],d[1]+eye.center[1]] as const;};
   expect(vachiEyeAperture(eye,...pt(0))).toBeCloseTo(1);
   expect(vachiScleraDepth(eye,...pt(1),.4)).toBeCloseTo(.391,9);
   expect(vachiScleraDepth(eye,...pt(1.001),.4)).toBeCloseTo(.391,9);
   expect(Math.abs(vachiScleraDepth(eye,...pt(.9999),.4)-.391)).toBeLessThan(1e-7);
   expect(vachiOpticalDepth(eye,...pt(0),.4,3)-.4).toBeLessThan(.041);
  }
 });
 it('keeps canonical optical pigment frames and bounded closed patches for every cue and wink',()=>{
  for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,1.1,4]){
   const pose=pashoProductPose(mood,t,false,[.8,-.4]),draw=withVachiFace(pose,true),head=pose.find(p=>p.name==='head')!;
   const patches=draw.filter(p=>p.name.startsWith('eye')&&p.geometry?.indices===vachiOpticalIndices());
   expect(patches).toHaveLength(10);
   for(const p of patches){
    const original=pose.find(q=>q.name===p.name)!,frame=vachiOpticalFrame(p,head),eye=vachiOpticalFrame(pose.find(q=>q.name==='eye-white'+(p.name.endsWith('-1')?-1:1))!,head),m=p.geometry!;
    expect(p.center).toEqual(original.center);expect(p.scale).toEqual(original.scale);expect(p.roll).toBe(original.roll);
    expect(m.vertices.length/6).toBe(82);
    for(let i=0;i<m.vertices.length;i+=6){
     const [u,v,w,nx,ny,nz]=m.vertices.subarray(i,i+6);
     expect([u,v,w,nx,ny,nz].every(Number.isFinite)).toBe(true);
     expect(Math.hypot(nx,ny,nz)).toBeCloseTo(1,5);
     const d=rotateModelPoint([u*p.scale[0],v*p.scale[1],0],0,frame.roll),x=d[0]+frame.center[0],y=d[1]+frame.center[1],z=w*p.scale[2]+frame.center[2],skin=head.scale[2]*vachiFaceFrontDepth(x/head.scale[0],y/head.scale[1]);
     const expected=i===m.vertices.length-6?skin-.03:vachiOpticalDepth(eye,x,y,skin,vachiOpticalRank(p.name));
     expect(z).toBeCloseTo(expected,5);expect(z-skin).toBeLessThan(.041);
    }
   }
  }
  const ordinary=pashoPose('welcome',2);expect(withVachiFace(ordinary,false)).toBe(ordinary);
 });
 it('shares one closed index topology and binds it on the actual rendering path',()=>{
  const indices=vachiOpticalIndices(),edges=new Map<string,number>();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
   const a=indices[i+j],b=indices[i+(j+1)%3],k=Math.min(a,b)+':'+Math.max(a,b);edges.set(k,(edges.get(k)??0)+1);
  }
  expect([...edges.values()].every(n=>n===2)).toBe(true);
  expect(Math.max(...indices)).toBe(81);
  expect(readFileSync('src/brand/pasho-renderer.ts','utf8')).toContain('part.geometry.indices===vachiOpticalIndices()?opticalElements');
  expect(readFileSync('src/brand/pasho-software-renderer.ts','utf8')).toContain('p.geometry??meshes.get(p.mesh)');
 });
});
