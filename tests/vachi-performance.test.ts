import {describe,it,expect} from 'vitest';
import {activityTransition,blendVachiParts,smoothVachiGaze,vachiEase,VACHI_TRANSITION_SECONDS} from '../src/brand/vachi-performance';
import {pashoPose,type Part} from '../src/brand/pasho-model';
import type {PashoMood} from '../src/brand/pasho-state';
const distance=(a:number[],b:number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
const part=(name:string,x=0,roll=0):Part=>({name,mesh:'sphere',center:[x,0,0],scale:[1,1,1],color:[1,0,0],roll,pitch:0});
describe('VACHI choreographed performance',()=>{
  it('eases activity boundaries deterministically with no discontinuity in weight',()=>{
    for(const [mood,edge,from,to] of [['welcome',.85,'arrival','wave'],['welcome',4,'wave','study'],['welcome',16,'study','coffee'],['welcome',22,'coffee','laptop'],['welcome',31,'laptop','rest'],['welcome',36,'rest','study'],['guide',7,'point','study'],['review',7,'inspect','study'],['celebrate',3.2,'celebrate','study']] as const){
      const start=activityTransition(mood,edge+.0001),mid=activityTransition(mood,edge+VACHI_TRANSITION_SECONDS/2),end=activityTransition(mood,edge+VACHI_TRANSITION_SECONDS+.001);
      expect(start.from).toBe(from);expect(start.to).toBe(to);expect(start.weight).toBeLessThan(.001);
      expect(mid.weight).toBeCloseTo(.5,3);expect(end.weight).toBe(1);
      expect(end.from).toBe(to);
    }
    expect(vachiEase(0)).toBe(0);expect(vachiEase(1)).toBe(1);
    expect(vachiEase(NaN)).toBe(0);
  });
  it('keeps body movement continuous and transitions props with positive scales',()=>{
    for(const [mood,edge] of [['welcome',.85],['welcome',4],['welcome',16],['welcome',22],['welcome',31],['welcome',36],['guide',7],['review',7],['celebrate',3.2]] as [PashoMood,number][]){
      const a=pashoPose(mood,edge-.0001),b=pashoPose(mood,edge+.0001);
      for(const name of ['head','hoodie','paw1','paw-1','eye1','tail','shoe-sole1']){
        expect(distance(a.find(p=>p.name===name)!.center,b.find(p=>p.name===name)!.center)).toBeLessThan(.015);
      }
      for(const t of [edge,edge+.19,edge+.39]){
        const pose=pashoPose(mood,t);
        expect(new Set(pose.map(p=>p.name)).size).toBe(pose.length);
        expect(pose.every(p=>p.scale.every(x=>Number.isFinite(x)&&x>0)&&p.center.every(Number.isFinite))).toBe(true);
        expect(pose).toEqual(pashoPose(mood,t));
      }
    }
    const half=pashoPose('welcome',16.19);
    expect(half.some(p=>p.name==='notebook')).toBe(true);
    expect(half.some(p=>p.name==='coffee-cup')).toBe(true);
    expect(pashoPose('welcome',16.5).some(p=>p.name==='notebook')).toBe(false);
  });
  it('uses shortest-angle rotation and bounded prop scales',()=>{
    const result=blendVachiParts([part('body',0,Math.PI-.1),part('book')],[part('body',2,-Math.PI+.1),part('cup')],.5);
    expect(result.find(p=>p.name==='body')?.center[0]).toBe(1);
    expect(result.find(p=>p.name==='body')?.roll).toBeCloseTo(Math.PI);
    expect(result.find(p=>p.name==='cup')?.scale[0]).toBe(.5);
    expect(result.find(p=>p.name==='book')?.scale[0]).toBe(.5);
  });
  it('keeps quiet and reduced-motion poses deterministic and gaze easing local',()=>{
    for(const mood of ['welcome','guide','review','thinking','celebrate','idle'] as const){
      expect(pashoPose(mood,3,true,[1,1])).toEqual(pashoPose(mood,30,true,[-1,-1]));
    }
    const once=smoothVachiGaze([0,0],[1,-1],.2);
    const twice=smoothVachiGaze(smoothVachiGaze([0,0],[1,-1],.1),[1,-1],.1);
    expect(once[0]).toBeCloseTo(twice[0]);expect(once[1]).toBeCloseTo(twice[1]);
    expect(once[0]).toBeGreaterThan(0);expect(once[0]).toBeLessThan(1);
    expect(smoothVachiGaze([0,0],[Infinity,NaN],NaN)).toEqual([0,0]);
  });
});
