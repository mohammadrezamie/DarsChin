import {describe,it,expect} from 'vitest';
import {secondaryMotion,rotateAroundAnchor} from '../src/brand/pasho-secondary-motion';
import {pashoPose} from '../src/brand/pasho-model';
describe('living mascot secondary motion',()=>{
  it('moves hair, both ears, tail and hoodie strings independently of torso breathing',()=>{
    const a=pashoPose('welcome',1.2), b=pashoPose('welcome',1.7);
    for(const name of ['forelock0','hair-highlight0','ear1','inner-ear1','tail','tail-tip','drawstring1','drawstring-tip1']){
      const x=a.find(p=>p.name===name)!,y=b.find(p=>p.name===name)!;
      expect(x.roll).not.toBe(y.roll);
    }
    expect(a.find(p=>p.name==='hoodie')!.roll).toBe(b.find(p=>p.name==='hoodie')!.roll);
  });
  it('preserves attachment distances and shared rotation of tail and ear layers',()=>{
    const root:[number,number,number]=[1,2,3],p:[number,number,number]=[2,2,3];
    const q=rotateAroundAnchor(p,root,Math.PI/2);
    expect(q[0]).toBeCloseTo(1);expect(q[1]).toBeCloseTo(3);expect(q[2]).toBe(3);
    const parts=pashoPose('welcome',1.4);
    for(const [a,b] of [['tail','tail-tip'],['ear1','inner-ear1']])expect(parts.find(x=>x.name===a)!.roll).toBe(parts.find(x=>x.name===b)!.roll);
  });
  it('is deterministic, finite and bounded even for invalid time and reduced motion',()=>{
    expect(secondaryMotion(5,'wave',true)).toEqual(secondaryMotion(0,'idle'));
    expect(pashoPose('welcome',1,true)).toEqual(pashoPose('welcome',17,true));
    for(const t of [NaN,-1,0,.4,2,1000])for(const activity of ['arrival','wave','rest','idle'] as const){
      const m=secondaryMotion(t,activity);expect(Object.values(m).every(v=>Number.isFinite(v)&&Math.abs(v)<.5)).toBe(true);
    }
  });
});
