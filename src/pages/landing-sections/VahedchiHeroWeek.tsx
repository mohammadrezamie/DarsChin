import React,{useId} from 'react';
import {CalendarDays,ArrowLeft,Clock,AlertTriangle} from 'lucide-react';
import {getSelectedCourses,getDemoTotalUnits,getDemoTimeConflicts,type DemoDay} from '../../demo/course-planner';
import {quickPlanInitial} from '../../demo/vahedchi-plan-studio';
import {heroWeekHours,inspectHeroWeek} from '../../demo/vahedchi-week-inspector';
import {scrollPreviewSection} from '../../brand/preview-section-navigation';

const shortDays=['ش','ی','د','س','چ','پ'];
const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
/** Shared sample selection, not an independent plan or real student record. */
export function VahedchiHeroWeek({selected=quickPlanInitial,reviewDay=null,onReviewDay}:{selected?:readonly string[];reviewDay?:DemoDay|null;onReviewDay?:(day:DemoDay|null)=>void}={}){
  const courses=getSelectedCourses(selected),conflicts=getDemoTimeConflicts(selected),week=inspectHeroWeek(selected);
  const review=week.find(d=>d.day===reviewDay),detailId=useId();
  return <section className="vc-hero-week" aria-label="نمونه برنامه هفتگی" data-conflict={conflicts.length>0}>
    <div className="vc-hero-week-title"><CalendarDays size={18} aria-hidden="true"/><strong>برنامه هفتگی نمونه</strong><a href="#vc-studio" onClick={scrollPreviewSection} aria-label="ویرایش برنامه نمونه"><ArrowLeft size={17} aria-hidden="true"/></a></div>
    <div className="vc-hero-week-grid">
      <span aria-hidden="true"/>
      {week.map((d,i)=>onReviewDay?<button type="button" className="vc-hero-week-day vc-hero-day-button" key={d.day} title={d.day} aria-label={'بررسی '+d.day} aria-pressed={reviewDay===d.day} aria-controls={detailId} data-review-day={d.day} onClick={()=>onReviewDay(reviewDay===d.day?null:d.day)}>{shortDays[i]}</button>:<span className="vc-hero-week-day" key={d.day} title={d.day}>{shortDays[i]}</span>)}
      {heroWeekHours.map((hour,i)=><React.Fragment key={hour}><span aria-hidden="true" className="vc-hero-week-time">{fa(hour)}</span>{week.map(d=>{
        const cell=d.cells[i];
        return <span aria-hidden="true" key={d.day} className="vc-hero-week-cell" data-occupied={cell.occupied} data-overlap={cell.overlap} data-day-focus={reviewDay===d.day}/>;
      })}</React.Fragment>)}
    </div>
    <p className="vc-hero-week-summary"><b>{fa(getDemoTotalUnits(selected))} واحد</b><span>{conflicts.length?fa(conflicts.length)+' تداخل زمانی':courses.length?'بدون تداخل ساعت':'برنامه خالی'}</span></p>
    <p>{courses.map(c=>c.name).join('، ')||'هنوز درسی انتخاب نشده.'}</p>
    {onReviewDay&&<div id={detailId} className="vc-hero-day-detail" data-open={Boolean(review)} role="region" aria-label="جزئیات روز نمونه">
      {!review?<p className="vc-hero-day-hint">برای دیدن ساعت کلاس‌ها، یک روز را انتخاب کن.</p>:<>
        <div className="vc-hero-day-heading"><strong>{review.day} · {fa(review.courses.length)} درس · {fa(review.units)} واحد</strong><button type="button" onClick={event=>{event.currentTarget.closest('.vc-hero-week')?.querySelector<HTMLButtonElement>('[data-review-day][aria-pressed=true]')?.focus();onReviewDay(null);}} aria-label="بستن جزئیات روز">بستن</button></div>
        {review.courses.length?<div className="vc-hero-day-courses">{review.courses.map(c=><div key={c.id} data-review-course={c.id}><Clock size={14} aria-hidden="true"/><b>{c.name}</b><small dir="ltr">{c.start}–{c.end}</small></div>)}</div>:<p>در این روز درسی انتخاب نشده.</p>}
        {review.conflicts.length>0&&<div className="vc-hero-day-warning"><AlertTriangle size={15} aria-hidden="true"/><span>{review.conflicts.map(c=>c.first.name+' و '+c.second.name).join('، ')} · تداخل ساعت</span></div>}
        <a href="#vc-studio" onClick={scrollPreviewSection}>تغییر درس‌های نمونه <ArrowLeft size={14} aria-hidden="true"/></a>
      </>}
    </div>}
  </section>;
}
