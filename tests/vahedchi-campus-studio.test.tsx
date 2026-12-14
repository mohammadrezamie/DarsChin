import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {buildDemoPlanOptions,getDemoPlanReaction,groupDemoPlan,makeDemoPlanHandoff,readDemoPlanHandoff,normalizePlanTarget,demoPlanTargets} from '../src/demo/vahedchi-plan-studio';
import {DEMO_COURSES,getDemoTimeConflicts,getDemoTotalUnits} from '../src/demo/course-planner';
import {VahedchiQuickPlan} from '../src/pages/landing-sections/VahedchiQuickPlan';
import {VahedchiJourneyMap} from '../src/pages/landing-sections/VahedchiJourneyMap';
import {pashoActivity} from '../src/brand/pasho-life';
import {pashoPose} from '../src/brand/pasho-model';
describe('VAHEDCHI sample semester studio',()=>{
  it('enumerates deterministic bounded options with real unit totals and no time overlaps',()=>{
    for(const target of demoPlanTargets)for(const mode of ['preserve','compact'] as const){
      const ids=['math2','circuits','physics'];
      const options=buildDemoPlanOptions(ids,target,mode);
      expect(options.length).toBeGreaterThan(0);expect(options.length).toBeLessThanOrEqual(3);
      expect(options).toEqual(buildDemoPlanOptions(ids,target,mode));
      expect(new Set(options.map(o=>o.ids.join(','))).size).toBe(options.length);
      for(const o of options){expect(o.units).toBe(getDemoTotalUnits(o.ids));expect(o.units).toBeLessThanOrEqual(target);expect(getDemoTimeConflicts(o.ids)).toHaveLength(0);expect(o.days).toBe(groupDemoPlan(o.ids).length);expect(o.retained+o.added.length).toBe(o.ids.length);}
      const all=Array.from({length:1<<DEMO_COURSES.length},(_,mask)=>DEMO_COURSES.filter((_,i)=>mask&(1<<i)).map(c=>c.id)).filter(ids=>getDemoTotalUnits(ids)<=target&&!getDemoTimeConflicts(ids).length);
      expect(options[0].units).toBe(Math.max(...all.map(getDemoTotalUnits)));
    }
    expect(normalizePlanTarget(9000)).toBe(12);
  });
  it('rejects unknown, duplicate, malformed and oversized handoff state, preserving an explicit empty plan',()=>{
    expect(readDemoPlanHandoff(makeDemoPlanHandoff(['math2','physics']))).toEqual(['math2','physics']);
    expect(readDemoPlanHandoff(makeDemoPlanHandoff([]))).toEqual([]);
    for(const state of [null,undefined,[],{kind:'unknown',ids:['math2']},{kind:'vahedchi-demo-plan-v1',ids:['real-student-id']},{kind:'vahedchi-demo-plan-v1',ids:['math2','math2']},{kind:'vahedchi-demo-plan-v1',ids:Array(20).fill('math2')},{kind:'vahedchi-demo-plan-v1',ids:Array(1)},{kind:'vahedchi-demo-plan-v1',ids:'math2'}])expect(readDemoPlanHandoff(state)).toBeNull();
    expect(makeDemoPlanHandoff(['bad','math2','math2']).ids).toEqual(['math2']);
  });
  it('derives mascot response from actual sample conflicts, never celebrating a conflict',()=>{
    expect(getDemoPlanReaction([])).toBe('empty');
    expect(getDemoPlanReaction(['math2','circuits'],true)).toBe('conflict');
    expect(getDemoPlanReaction(['math2','physics'])).toBe('clear');
    expect(getDemoPlanReaction(['math2','physics'],true)).toBe('applied');
    expect(pashoActivity('celebrate',1)).toBe('celebrate');
    expect(pashoPose('celebrate',1).some(p=>p.name==='cheer-smile')).toBe(true);
    expect(pashoPose('celebrate',1,true)).toEqual(pashoPose('celebrate',5,true));
  });
  it('renders actual eight fixtures, plan controls and real demo destinations',()=>{
    const s=renderToStaticMarkup(<MemoryRouter><VahedchiQuickPlan/><VahedchiJourneyMap/></MemoryRouter>);
    for(const c of DEMO_COURSES)expect(s).toContain(c.name);
    for(const copy of ['هدف واحد نمونه','روزهای کلاس کمتر','ساخت گزینه‌های نمونه','برنامه هفتگی من','انتقال به برنامه‌ریز کامل','فقط تداخل ساعت'])expect(s).toContain(copy);
    for(const to of ['/help','/demo','/demo/student','/demo/admin'])expect(s).toContain('href="'+to+'"');
  });
});
