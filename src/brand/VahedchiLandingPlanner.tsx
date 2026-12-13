import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,BookOpen,CalendarDays,Check,LayoutGrid} from 'lucide-react';
import {VahedchiMark} from './VahedchiMark';
import {DEMO_INITIAL_IDS,getSelectedCourses,getDemoTotalUnits,getDemoTimeConflicts} from '../demo/course-planner';

const fa=(n:number)=>n.toLocaleString('fa-IR');
/** Only explicit synthetic builds display the fixture's actual values. The
 * operational landing explains the process without a fake personal record. */
export function VahedchiLandingPlanner({demo,scheduleTarget}:{demo:boolean;scheduleTarget:string}){
 const sample=demo?getSelectedCourses(DEMO_INITIAL_IDS):[];
 return <div className="vh-preview" data-planner-presentation={demo?'synthetic':'workflow'}>
  <div className="vh-preview-top"><div className="vh-preview-heading"><span className="vh-preview-mark"><VahedchiMark/></span><div><p>میز کار دانشجو</p><h2>{demo?'برنامه ترم من':'برنامه‌ریز تحصیلی'}</h2></div></div>{demo&&<span className="vh-sample-tag">داده نمونه</span>}</div>
  {demo?<><div className="vh-preview-metrics">
   <div><span>واحدهای انتخاب‌شده</span><strong>{fa(getDemoTotalUnits(DEMO_INITIAL_IDS))} <small>واحد</small></strong></div>
   <div><span>تداخل زمانی نمونه</span><strong>{fa(getDemoTimeConflicts(DEMO_INITIAL_IDS).length)}</strong></div>
  </div><div className="vh-preview-list"><h3><CalendarDays size={18} aria-hidden="true"/> کلاس‌های انتخاب‌شده</h3>{sample.map(c=><div className="vh-preview-course" key={c.id}><span className="vh-course-icon"><Check size={18} aria-hidden="true"/></span><div><strong>{c.name}</strong><span>{c.day} · {fa(c.units)} واحد</span></div><time dir="ltr">{c.start}–{c.end}</time></div>)}</div></>:
  <ol className="vh-plan-workflow" aria-label="مراحل آماده‌سازی برنامه">{[{icon:BookOpen,title:'پرونده تحصیلی',desc:'چارت و درس‌های گذرانده'},{icon:LayoutGrid,title:'انتخاب درس و گروه',desc:'پیشنهادها، پیش‌نیازها و استادان'},{icon:CalendarDays,title:'برنامه هفتگی',desc:'بررسی تداخل و اولویت‌ها'}].map(({icon:Icon,title,desc},i)=><li key={title}><span className="vh-workflow-icon"><Icon size={21} aria-hidden="true"/></span><div><strong>{title}</strong><small>{desc}</small></div><span className="vh-workflow-index" aria-hidden="true">{fa(i+1)}</span></li>)}</ol>}
  <Link to={scheduleTarget} className="vh-preview-link">{demo?'مشاهده برنامه هفتگی':'شروع با اطلاعات تحصیلی خودت'} <ArrowLeft size={17} aria-hidden="true"/></Link>
 </div>;
}
