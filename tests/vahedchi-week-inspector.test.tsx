import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {DEMO_COURSES,DEMO_DAYS,getSelectedCourses,getDemoTimeConflicts,getDemoTotalUnits} from '../src/demo/course-planner';
import {inspectHeroWeek,heroWeekDayCue} from '../src/demo/vahedchi-week-inspector';
import {VahedchiHeroWeek} from '../src/pages/landing-sections/VahedchiHeroWeek';

describe('interactive synthetic week inspector',()=>{
  it('preserves selected courses, units and conflict pairs over every fixture subset',()=>{
    for(let mask=0;mask<(1<<DEMO_COURSES.length);mask++){
      const ids=DEMO_COURSES.filter((_,i)=>Boolean(mask&(1<<i))).map(c=>c.id);
      const week=inspectHeroWeek(ids);
      expect(week.map(d=>d.day)).toEqual(DEMO_DAYS);
      expect(week.flatMap(d=>d.courses.map(c=>c.id)).sort()).toEqual(getSelectedCourses(ids).map(c=>c.id).sort());
      expect(week.reduce((sum,d)=>sum+d.units,0)).toBe(getDemoTotalUnits(ids));
      expect(week.flatMap(d=>d.conflicts)).toEqual(getDemoTimeConflicts(ids));
      expect(week.every(d=>d.cells.length===4&&d.cells.every(c=>!c.overlap||c.occupied))).toBe(true);
    }
  });
  it('distinguishes partial overlaps and empty days; rejects unknown IDs through canonical selection',()=>{
    const week=inspectHeroWeek(['math2','circuits','math2','unknown']);
    expect(week[0].cells.map(c=>[c.occupied,c.overlap])).toEqual([[true,true],[true,false],[false,false],[false,false]]);
    expect(week[1].courses).toEqual([]);
    expect(heroWeekDayCue(['math2','circuits'],'شنبه').mood).toBe('review');
    expect(heroWeekDayCue(['math2','circuits'],'پنجشنبه').mood).toBe('guide');
    expect(heroWeekDayCue(['math2'],'شنبه').mood).toBe('thinking');
  });
  it('renders actual buttons, exact times and an explicit conflict only for the inspected day',()=>{
    const html=renderToStaticMarkup(<VahedchiHeroWeek selected={['math2','circuits','physics']} reviewDay="شنبه" onReviewDay={()=>{}}/>);
    expect(html.match(/data-review-day=/g)).toHaveLength(6);
    expect(html.match(/data-review-course=/g)).toHaveLength(2);
    expect(html).toContain('08:00–10:00');expect(html).toContain('09:00–11:00');
    expect(html).toContain('vc-hero-day-warning');expect(html).toContain('aria-pressed="true"');
    const empty=renderToStaticMarkup(<VahedchiHeroWeek selected={['math2']} reviewDay="پنجشنبه" onReviewDay={()=>{}}/>);
    expect(empty).toContain('در این روز درسی انتخاب نشده');expect(empty).not.toContain('data-review-course=');
  });
});
