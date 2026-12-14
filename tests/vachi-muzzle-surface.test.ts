import {describe,it,expect} from 'vitest';
import {pashoProductPose,pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {withVachiFace,vachiFaceFrontDepth} from '../src/brand/vachi-face';
import {vachiOpticalFrame,vachiOpticalIndices} from '../src/brand/vachi-optical-surface';
import {vachiMouthRelief,vachiNoseRelief} from '../src/brand/vachi-muzzle-surface';
import {rotateModelPoint} from '../src/brand/vachi-spatial';
const names=['signature-mouth','signature-teeth','signature-tongue','nose','nose-glint'];
describe('VACHI connected muzzle details',()=>{
 it('tapers the mouth and nose at their boundary and limits visible relief',()=>{
  expect(vachiMouthRelief(1,.12)).toBeCloseTo(-.003,8);
  expect(vachiNoseRelief(.86,0)).toBeCloseTo(-.004,8);
  for(let i=0;i<=40;i++)for(let j=0;j<=40;j++){
   const u=i/20-1,v=j/20-1;
   expect(vachiMouthRelief(u,v)).toBeGreaterThanOrEqual(-.003);
   expect(vachiMouthRelief(u,v)).toBeLessThan(.015);
   expect(vachiNoseRelief(u,v)).toBeGreaterThanOrEqual(-.004);
   expect(vachiNoseRelief(u,v)).toBeLessThan(.036);
  }
 });
 it('keeps all five actual muzzle patches seated on the sculpted head with canonical pose transforms',()=>{
  for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,1.1,4]){
   const pose=pashoProductPose(mood,t,false,[.8,-.4]),draw=withVachiFace(pose,true),head=pose.find(p=>p.name==='head')!;
   for(const name of names){
    const p=draw.find(p=>p.name===name)!,original=pose.find(p=>p.name===name)!,frame=vachiOpticalFrame(p,head),m=p.geometry!;
    expect(p.center).toEqual(original.center);expect(p.scale).toEqual(original.scale);expect(p.roll).toBe(original.roll);
    expect(m.indices).toBe(vachiOpticalIndices());expect(m.vertices.length/6).toBe(82);
    for(let i=0;i<m.vertices.length;i+=6){
     const [u,v,w,nx,ny,nz]=m.vertices.subarray(i,i+6);
     expect([u,v,w,nx,ny,nz].every(Number.isFinite)).toBe(true);
     expect(Math.hypot(nx,ny,nz)).toBeCloseTo(1,5);
     const d=rotateModelPoint([u*p.scale[0],v*p.scale[1],0],0,frame.roll),x=d[0]+frame.center[0],y=d[1]+frame.center[1],z=w*p.scale[2]+frame.center[2],skin=head.scale[2]*vachiFaceFrontDepth(x/head.scale[0],y/head.scale[1]);
     expect(z-skin).toBeGreaterThan(-.031);
     expect(z-skin).toBeLessThan(name.startsWith('nose')?.040:.019);
    }
   }
  }
  expect(withVachiFace(pashoHeroPose('welcome',0,true),true)).toEqual(withVachiFace(pashoHeroPose('welcome',100,true),true));
  const ordinary=pashoPose('welcome',0);expect(withVachiFace(ordinary,false)).toBe(ordinary);
 });
 it('makes calm and open expressions distinct while retaining the same shared topology',()=>{
  const calm=withVachiFace(pashoProductPose('idle',0,true),true),open=withVachiFace(pashoProductPose('celebrate',0,true),true);
  const get=(pose:typeof calm)=>pose.find(p=>p.name==='signature-mouth')!;
  expect(get(open).scale[1]).toBeGreaterThan(get(calm).scale[1]);
  expect(get(open).geometry?.indices).toBe(get(calm).geometry?.indices);
 });
});
