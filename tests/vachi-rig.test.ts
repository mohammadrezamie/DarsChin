import {describe,it,expect} from 'vitest';
import {solveVachiArm,VACHI_ARM_LENGTHS} from '../src/brand/vachi-rig';
import {pashoPose,buildMesh,type Vec3} from '../src/brand/pasho-model';
import {segmentPose} from '../src/brand/vachi-spatial';
const distance=(a:Vec3,b:Vec3)=>Math.hypot(...a.map((v,i)=>v-b[i]));
describe('VACHI coherent arm rig and face sculpture',()=>{
  it('maintains fixed segment lengths for reachable, unreachable and coincident hand goals',()=>{
    for(const side of [-1,1])for(const goal of [[0,0,0],[.4,.2,.3],[20,20,20],[-1,-1,-1],[0,1,0]] as Vec3[]){
      const p=solveVachiArm([0,0,0],goal,side);
      expect(distance(p.root,p.elbow)).toBeCloseTo(VACHI_ARM_LENGTHS.upper,8);
      expect(distance(p.elbow,p.hand)).toBeCloseTo(VACHI_ARM_LENGTHS.lower,8);
      expect([...p.root,...p.elbow,...p.hand].every(Number.isFinite)).toBe(true);
    }
  });
  it('keeps animated and blended arm joints connected and preserves wrist attachment',()=>{
    for(const mood of ['welcome','thinking','guide','review','celebrate','idle'] as const)for(const t of [0,.5,.86,1.3,3.21,4.19,7.19,16.19,18,24,33]){
      const parts=pashoPose(mood,t),torso=parts.find(p=>p.name==='hoodie')!;
      for(const side of [-1,1]){
        const root:Vec3=[side*.43,torso.center[1]+.20,.01];
        const e=parts.find(p=>p.name==='elbow'+side)!,h=parts.find(p=>p.name==='paw'+side)!;
        const upper=parts.find(p=>p.name==='sleeve'+side)!,lower=parts.find(p=>p.name==='forearm'+side)!,wrist=parts.find(p=>p.name==='wrist'+side)!;
        expect(distance(root,e.center)).toBeCloseTo(.40,7);
        expect(distance(e.center,h.center)).toBeCloseTo(.37,7);
        expect(upper.center).toEqual(segmentPose(root,e.center).center);
        expect(lower.center).toEqual(segmentPose(e.center,h.center).center);
        expect(distance(wrist.center,h.center)).toBeCloseTo(.37*.13,7);
      }
    }
  });
  it('uses original face-specific meshes with finite normalized normals and a tighter cheek silhouette',()=>{
    const pose=pashoPose('welcome',2);
    for(const [name,kind] of [['head','fox-head'],['cheek1','cheek'],['muzzle','muzzle']] as const){
      expect(pose.find(p=>p.name===name)?.mesh).toBe(kind);
      for(const quality of ['full','low'] as const){
        const data=buildMesh(kind,quality);
        expect(data.length%18).toBe(0);
        for(let i=0;i<data.length;i+=6)expect(Math.hypot(data[i+3],data[i+4],data[i+5])).toBeCloseTo(1,4);
      }
    }
    expect(pose.find(p=>p.name==='cheek1')!.scale[1]).toBeLessThan(.24);
    expect(pose.some(p=>p.name==='cheek-tuft1')).toBe(true);
    expect(pashoPose('welcome',1,true)).toEqual(pashoPose('welcome',9,true));
  });
  it('keeps coffee cup layers attached to one hand after reach clamping',()=>{
    const p=pashoPose('welcome',18),hand=p.find(x=>x.name==='paw1')!,cup=p.find(x=>x.name==='coffee-cup')!,lid=p.find(x=>x.name==='coffee-lid')!;
    expect(cup.center[0]-hand.center[0]).toBeCloseTo(0);
    expect(cup.center[1]-hand.center[1]).toBeCloseTo(.12);
    expect(cup.center[2]-hand.center[2]).toBeCloseTo(.06);
    expect(lid.center[1]-cup.center[1]).toBeCloseTo(.13);
  });
});
