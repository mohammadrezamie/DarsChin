import React from 'react';
import {CalendarDays,ArrowLeft} from 'lucide-react';
import {DEMO_DAYS,getSelectedCourses} from '../../demo/course-planner';
import {quickPlanInitial} from '../../demo/vahedchi-plan-studio';
import {scrollPreviewSection} from '../../brand/preview-section-navigation';

/** Compact illustrative schedule derived from the same fictional fixtures as
 * the interactive studio. No fabricated recommendation or live student data. */
export function VahedchiHeroWeek(){
  const courses=getSelectedCourses(quickPlanInitial);
  const hours=[8,10,12,14];
  return <section className="vc-hero-week" aria-label="نمونه برنامه هفتگی">
    <div className="vc-hero-week-title"><CalendarDays size={18} aria-hidden="true"/><strong>برنامه هفتگی نمونه</strong><a href="#vc-studio" onClick={scrollPreviewSection} aria-label="ویرایش برنامه نمونه"><ArrowLeft size={17} aria-hidden="true"/></a></div>
    <div className="vc-hero-week-grid">
      <span aria-hidden="true"/>
      {DEMO_DAYS.map(day=><span className="vc-hero-week-day" key={day}>{day.slice(0,2)}</span>)}
      {hours.map(hour=><React.Fragment key={hour}><span className="vc-hero-week-time">{new Intl.NumberFormat('fa-IR').format(hour)}</span>{DEMO_DAYS.map(day=>{
        const occupied=courses.some(c=>c.day===day&&Number(c.start.slice(0,2))<hour+2&&Number(c.end.slice(0,2))>hour);
        return <span key={day} className="vc-hero-week-cell" data-occupied={occupied} aria-hidden="true"/>;
      })}</React.Fragment>)}
    </div>
    <p>{courses.map(c=>c.name).join('، ')}</p>
  </section>;
}
