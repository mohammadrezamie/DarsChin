import React from 'react';
import {CalendarDays,ArrowLeft} from 'lucide-react';
import {DEMO_DAYS,getSelectedCourses,getDemoTotalUnits,getDemoTimeConflicts} from '../../demo/course-planner';
import {quickPlanInitial} from '../../demo/vahedchi-plan-studio';
import {scrollPreviewSection} from '../../brand/preview-section-navigation';

const shortDays=['ش','ی','د','س','چ','پ'];
const hours=[8,10,12,14];
const minutes=(value:string)=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
/** Shared sample selection, not an independent plan or real student record. */
export function VahedchiHeroWeek({selected=quickPlanInitial}:{selected?:readonly string[]}={}){
  const courses=getSelectedCourses(selected),conflicts=getDemoTimeConflicts(selected);
  const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
  return <section className="vc-hero-week" aria-label="نمونه برنامه هفتگی" data-conflict={conflicts.length>0}>
    <div className="vc-hero-week-title"><CalendarDays size={18} aria-hidden="true"/><strong>برنامه هفتگی نمونه</strong><a href="#vc-studio" onClick={scrollPreviewSection} aria-label="ویرایش برنامه نمونه"><ArrowLeft size={17} aria-hidden="true"/></a></div>
    <div className="vc-hero-week-grid" aria-hidden="true">
      <span/>
      {DEMO_DAYS.map((day,i)=><span className="vc-hero-week-day" key={day} title={day}>{shortDays[i]}</span>)}
      {hours.map(hour=><React.Fragment key={hour}><span className="vc-hero-week-time">{fa(hour)}</span>{DEMO_DAYS.map(day=>{
        const within=courses.filter(c=>c.day===day&&minutes(c.start)<(hour+2)*60&&minutes(c.end)>hour*60);
        const overlap=conflicts.some(({first,second})=>first.day===day&&Math.max(minutes(first.start),minutes(second.start),hour*60)<Math.min(minutes(first.end),minutes(second.end),(hour+2)*60));
        return <span key={day} className="vc-hero-week-cell" data-occupied={within.length>0} data-overlap={overlap}/>;
      })}</React.Fragment>)}
    </div>
    <p className="vc-hero-week-summary"><b>{fa(getDemoTotalUnits(selected))} واحد</b><span>{conflicts.length?fa(conflicts.length)+' تداخل زمانی':courses.length?'بدون تداخل ساعت':'برنامه خالی'}</span></p>
    <p>{courses.map(c=>c.name).join('، ')||'هنوز درسی انتخاب نشده.'}</p>
  </section>;
}
