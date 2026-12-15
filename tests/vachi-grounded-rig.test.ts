import {describe,it,expect} from 'vitest';
import {solveVachiLeg,VACHI_LEG_LENGTHS} from '../src/brand/vachi-rig';
import {pashoPose,type Vec3} from '../src/brand/pasho-model';
import {VACHI_DECK_Y,withVachiStage,isFixedVachiStagePart} from '../src/brand/vachi-stage';
import {walkCycle} from '../src/brand/pasho-motion';
const distance=(a:Vec3,b:Vec3)=>Math.hypot(...a.map((v,i)=>v-b[i]));
describe('VACHI grounded lower body',()=>{
  it('preserves both leg lengths for bounded, distant and coincident goals',()=>{
    for(const s of [-1,1])for(const goal of [[0,0,0],[.1,-.4,.15],[0,0,20],[1,-1,1]] as Vec3[]){
      const p=solveVachiLeg([0,0,0],goal,s);
      expect(distance(p.hip,p.knee)).toBeCloseTo(VACHI_LEG_LENGTHS.upper,8);
      expect(distance(p.knee,p.ankle)).toBeCloseTo(VACHI_LEG_LENGTHS.lower,8);
    }
  });
  it('maintains leg geometry and floor clearance throughout arrival and ordinary activities',()=>{
    for(const mood of ['welcome','thinking','guide','review','celebrate','idle'] as const)for(const t of [...Array.from({length:86},(_,i)=>i/100),1.2,3.21,4.19,7.19,16.19,18,24,33]){
      const pose=pashoPose(mood,t),torso=pose.find(p=>p.name==='hoodie')!;
      const clearances:number[]=[];
      for(const s of [-1,1]){
        const shoe=pose.find(p=>p.name==='shoe'+s)!,sole=pose.find(p=>p.name==='shoe-sole'+s)!,knee=pose.find(p=>p.name==='knee'+s)!,cuff=pose.find(p=>p.name==='ankle-cuff'+s)!;
        const hip:Vec3=[s*.23,torso.center[1]-.43,0];
        expect(distance(hip,knee.center)).toBeCloseTo(.29,7);
        expect(distance(knee.center,cuff.center)).toBeCloseTo(.27,7);
        expect(distance(cuff.center,[shoe.center[0],shoe.center[1]+.13,shoe.center[2]-.055])).toBeLessThan(1e-7);
        const clearance=sole.center[1]-sole.scale[1]-VACHI_DECK_Y;
        expect(clearance).toBeGreaterThanOrEqual(-1e-7);
        clearances.push(clearance);
      }
      if(mood!=='celebrate')expect(Math.min(...clearances)).toBeCloseTo(0,7);
    }
  });
  it('settles arrival with a smooth envelope and attaches contact patches to solved shoes',()=>{
    expect(Math.abs(walkCycle(.0001).lift)).toBeLessThan(.000001);
    expect(Math.abs(walkCycle(.8499).stride)).toBeLessThan(.000001);
    expect(walkCycle(.85)).toEqual({stride:0,lift:0,bob:0});
    const pose=pashoPose('welcome',.4),scene=withVachiStage(pose,true);
    for(const s of [-1,1]){
      const shadow=scene.find(p=>p.name==='stage-shadow-foot'+s)!,sole=pose.find(p=>p.name==='shoe-sole'+s)!;
      expect(shadow.center[0]).toBe(sole.center[0]);
      expect(shadow.center[2]).toBe(sole.center[2]);
      expect(shadow.center[1]).toBeGreaterThan(VACHI_DECK_Y);
      expect(isFixedVachiStagePart(shadow.name)).toBe(false);
    }
    expect(pashoPose('welcome',1,true)).toEqual(pashoPose('welcome',9,true));
  });
});
