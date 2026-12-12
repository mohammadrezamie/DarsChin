import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {solveStudioConstraints,measureStudioWeek,studioConstraintViolations} from '../src/demo/vahedchi-studio-constraints';
import {getDemoTimeConflicts,getDemoTotalUnits,getSelectedCourses,DEMO_DAYS} from '../src/demo/course-planner';
import {VahedchiQuickPlan} from '../src/pages/landing-sections/VahedchiQuickPlan';
import {vachiHeadRoll,articulateVachiHead} from '../src/brand/vachi-expression';
import {pashoPose} from '../src/brand/pasho-model';
describe('VAHEDCHI constrained sample studio',()=>{
  it('explains incompatible required courses, unavailable days and targets without relaxing them',()=>{
    expect(solveStudioConstraints([],12,'preserve',{required:['math2','circuits'],unavailableDays:[]}).issues).toContain('required-conflict');
    expect(solveStudioConstraints([],6,'compact',{required:['math2','physics','logic'],unavailableDays:[]}).issues).toContain('required-over-target');
    expect(solveStudioConstraints([],12,'gaps',{required:['math2'],unavailableDays:['شنبه']}).issues).toContain('required-unavailable');
    expect(solveStudioConstraints([],12,'preserve',{required:[],unavailableDays:DEMO_DAYS}).options).toHaveLength(0);
  });
  it('never violates required courses or excluded days and correctly measures week time',()=>{
    const constraints={required:['physics'],unavailableDays:['شنبه','پنجشنبه'] as const};
    const result=solveStudioConstraints(['physics','math2'],12,'gaps',constraints);
    expect(result.options.length).toBeGreaterThan(0);
    for(const o of result.options){
      expect(o.ids).toContain('physics');
      expect(getSelectedCourses(o.ids).every(c=>!constraints.unavailableDays.some(d=>d===c.day))).toBe(true);
      expect(getDemoTimeConflicts(o.ids)).toHaveLength(0);
      expect(o.units).toBe(getDemoTotalUnits(o.ids));
      expect(o.units).toBeLessThanOrEqual(12);
      expect(studioConstraintViolations(o.ids,constraints)).toEqual({missing:[],unavailable:[]});
    }
    expect(measureStudioWeek(['math2','circuits'])).toEqual({days:1,classMinutes:180,gapMinutes:0});
    expect(measureStudioWeek(['em','lab'])).toEqual({days:1,classMinutes:240,gapMinutes:60});
    expect(measureStudioWeek([])).toEqual({days:0,classMinutes:0,gapMinutes:0});
    expect(studioConstraintViolations(['math2'],constraints)).toEqual({missing:['physics'],unavailable:['math2']});
  });
  it('renders native constraint controls, time metrics and undo',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiQuickPlan/></MemoryRouter>);
    for(const copy of ['تنظیمات پیشرفته برنامه','درس‌هایی که حتماً می‌خواهم','روزهای نامناسب','فاصله کمتر بین کلاس‌ها','بازگشت یک تغییر'])expect(html).toContain(copy);
    expect(html).toContain('type="checkbox"');
  });
});
describe('VACHI coherent expression',()=>{
  it('keeps head attachments coherent and reduced motion deterministic',()=>{
    const parts=[{center:[1,1,0] as [number,number,number],roll:0},{center:[1,0,0] as [number,number,number],roll:.2}];
    articulateVachiHead(parts,0,[0,0,0],Math.PI/2);
    expect(parts[0].center[0]).toBeCloseTo(-1);
    expect(parts[1].center[1]).toBeCloseTo(1);
    expect(parts[1].roll).toBeCloseTo(Math.PI/2+.2);
    expect(vachiHeadRoll(2,'inspect',[1,0],true)).toBe(0);
    expect(vachiHeadRoll(2,'inspect',[1,0],false)).toBeGreaterThan(vachiHeadRoll(2,'inspect',[-1,0],false));
    const a=pashoPose('welcome',2,false,[-1,0]),b=pashoPose('welcome',2,false,[1,0]);
    expect(a.find(x=>x.name==='head')?.roll).not.toBe(b.find(x=>x.name==='head')?.roll);
    expect(a.find(x=>x.name==='hoodie')).toEqual(b.find(x=>x.name==='hoodie'));
    expect(a.some(x=>x.name==='eye-iris1')).toBe(true);
    expect(pashoPose('review',1,true)).toEqual(pashoPose('review',9,true));
  });
});
