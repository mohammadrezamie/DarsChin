import React from 'react';
import {LockKeyhole,CalendarOff,Clock3} from 'lucide-react';
import {DEMO_DAYS,getSelectedCourses,type DemoDay} from '../../demo/course-planner';
import type {StudioConstraints,StudioIssue} from '../../demo/vahedchi-studio-constraints';
export const studioIssueText:Record<StudioIssue,string>={
  'required-conflict':'درس‌های قفل‌شده با هم تداخل ساعت دارند. حداقل یکی را آزاد کن.',
  'required-over-target':'مجموع واحد درس‌های قفل‌شده از هدف بیشتر است. هدف را تغییر بده یا قفل یک درس را بردار.',
  'required-unavailable':'یکی از درس‌های قفل‌شده در روز نامناسب قرار دارد. محدودیت روز یا قفل درس را تغییر بده.',
  'no-courses':'با این محدودیت‌ها برنامه نمونه‌ای پیدا نشد.',
};
export function VahedchiConstraintPanel({selected,constraints,onRequired,onDay,onReset}:{selected:readonly string[];constraints:StudioConstraints;onRequired:(id:string)=>void;onDay:(day:DemoDay)=>void;onReset:()=>void}){
  const courses=getSelectedCourses(selected);
  return <details className="vc-constraints">
    <summary><LockKeyhole size={17} aria-hidden="true"/> تنظیمات پیشرفته برنامه <span>{constraints.required.length+constraints.unavailableDays.length} محدودیت</span></summary>
    <div className="vc-constraint-body">
      <fieldset><legend><LockKeyhole size={15} aria-hidden="true"/> درس‌هایی که حتماً می‌خواهم</legend>
        <p>قفل‌ها فقط هنگام ساخت گزینه‌ها اعمال می‌شوند.</p>
        <div className="vc-constraint-grid">{getSelectedCourses([...selected,...constraints.required]).map(c=><label key={c.id}><input type="checkbox" checked={constraints.required.includes(c.id)} onChange={()=>onRequired(c.id)}/><span>{c.name}</span></label>)}</div>
        {!courses.length&&!constraints.required.length&&<p>ابتدا درسی را انتخاب کن.</p>}
      </fieldset>
      <fieldset><legend><CalendarOff size={15} aria-hidden="true"/> روزهای نامناسب</legend>
        <div className="vc-day-grid">{DEMO_DAYS.map(day=><label key={day}><input type="checkbox" checked={constraints.unavailableDays.includes(day)} onChange={()=>onDay(day)}/><span>{day}</span></label>)}</div>
      </fieldset>
      <button type="button" className="vc-small" onClick={onReset}>پاک کردن محدودیت‌ها</button>
    </div>
  </details>;
}
export function StudioTimeMetrics({days,gapMinutes,classMinutes}:{days:number;gapMinutes:number;classMinutes:number}){
  const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
  const duration=(n:number)=>n===0?'۰ دقیقه':(Math.floor(n/60)?fa(Math.floor(n/60))+' ساعت ':'')+(n%60?fa(n%60)+' دقیقه':'');
  return <div className="vc-time-metrics" aria-label="آمار زمان برنامه نمونه">
    <span><b>{fa(days)}</b> روز کلاس</span><span><b>{duration(classMinutes)}</b> زمان کلاس</span><span><Clock3 size={15} aria-hidden="true"/><b>{duration(gapMinutes)}</b> فاصله کلاس‌ها</span>
  </div>;
}
