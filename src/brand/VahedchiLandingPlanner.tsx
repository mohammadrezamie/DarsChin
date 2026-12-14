import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,BookOpen,CalendarDays,Check,ChevronDown,LayoutGrid,Plus,RotateCcw} from 'lucide-react';
import {VahedchiMark} from './VahedchiMark';
import {DEMO_COURSES,DEMO_DAYS,type DemoCourse} from '../demo/course-planner';
import './public-product-tours.css';
import {initialLandingSample,landingSample,landingSampleCue,toggleLandingCourse} from './landing-sample';
import type {PashoCue} from './pasho-state';

const fa=(n:number)=>n.toLocaleString('fa-IR');
/** Only explicit synthetic builds display the fixture's actual values. The
 * operational landing explains the process without a fake personal record. */
export function VahedchiLandingPlanner({demo,scheduleTarget,onSampleCue,showWeekGrid=false}:{demo:boolean;scheduleTarget:string;onSampleCue?:(cue:PashoCue)=>void;showWeekGrid?:boolean}){
 const [ids,setIds]=useState(initialLandingSample);
 const sample=landingSample(ids);
 const change=(next:string[])=>{setIds(next);onSampleCue?.(landingSampleCue(next));};
 const statusText=sample.status==='empty'?'هنوز درس نمونه‌ای انتخاب نشده است.':sample.status==='conflict'?
  fa(sample.conflicts.length)+' تداخل ساعت کلاس در برنامه نمونه.':'در ساعت کلاس‌های این نمونه تداخلی شناسایی نشد.';
 return <div className="vh-preview" data-planner-presentation={demo?'synthetic':'workflow'}>
  <div className="vh-preview-top"><div className="vh-preview-heading"><span className="vh-preview-mark"><VahedchiMark/></span><div><p>میز کار دانشجو</p><h2>{demo?'برنامه ترم من':'برنامه‌ریز تحصیلی'}</h2></div></div>{demo&&<span className="vh-sample-tag">داده نمونه</span>}</div>
  {demo?<><div className="vh-preview-metrics">
   <div><span>واحدهای انتخاب‌شده</span><strong data-sample-units>{fa(sample.units)} <small>واحد</small></strong></div>
   <div data-sample-conflict-count={sample.conflicts.length}><span>تداخل زمانی نمونه</span><strong>{fa(sample.conflicts.length)}</strong></div>
  </div>
  <ul className="vh-week-strip" aria-label="روزهای برنامه نمونه">{sample.days.map(({day,count,conflict})=><li key={day} data-state={conflict?'conflict':count?'chosen':'empty'}><span>{day}</span><strong>{fa(count)}</strong><small>{conflict?'تداخل':count?'کلاس':'—'}</small></li>)}</ul>
  {showWeekGrid&&<WeekPreview courses={sample.courses} conflictIds={sample.conflictIds}/>}
  <div className="vh-preview-list"><h3><CalendarDays size={18} aria-hidden="true"/> کلاس‌های انتخاب‌شده</h3>
   {sample.courses.length===0?<p className="vh-sample-empty">از بخش تغییر درس‌های نمونه، یک کلاس به برنامه اضافه کن.</p>:sample.courses.map(c=><div className="vh-preview-course" key={c.id} data-sample-selected={c.id} data-conflict={sample.conflictIds.has(c.id)}><span className="vh-course-icon">{sample.conflictIds.has(c.id)?<AlertTriangle size={18} aria-hidden="true"/>:<Check size={18} aria-hidden="true"/>}</span><div><strong>{c.name}</strong><span>{c.day} · {fa(c.units)} واحد{sample.conflictIds.has(c.id)?' · تداخل':''}</span></div><time dir="ltr">{c.start}–{c.end}</time></div>)}
  </div>
  <div className="vh-sample-feedback" data-sample-status={sample.status}><p role="status" aria-live="polite" aria-atomic="true">{statusText}</p>
   {sample.conflicts.length>0&&<ul aria-label="تداخل‌های نمونه">{sample.conflicts.map(({first,second})=><li key={first.id+':'+second.id}>{first.name} با {second.name}</li>)}</ul>}
  </div>
  <details className="vh-sample-editor"><summary><span>تغییر درس‌های نمونه</span><ChevronDown size={18} aria-hidden="true"/></summary>
   <p>با اضافه یا کم کردن درس‌ها، واحدها و تداخل ساعت را همین‌جا ببین. تغییرات موقتی‌اند و به هیچ حساب یا برنامه‌ای منتقل نمی‌شوند.</p>
   <div role="group" aria-label="انتخاب درس‌های نمونه" className="vh-sample-options">{DEMO_COURSES.map(c=>{
    const checked=ids.includes(c.id);
    return <button type="button" key={c.id} data-landing-sample-choice={c.id} aria-pressed={checked} onClick={()=>change(toggleLandingCourse(ids,c.id))}><span className="vh-sample-choice-icon">{checked?<Check size={16} aria-hidden="true"/>:<Plus size={16} aria-hidden="true"/>}</span><span><strong>{c.name}</strong><small>{c.day} · <bdi dir="ltr">{c.start}–{c.end}</bdi></small></span></button>;
   })}</div>
   <div className="vh-sample-actions"><button type="button" onClick={()=>change(initialLandingSample())}><RotateCcw size={16} aria-hidden="true"/> بازگردانی نمونه</button><button type="button" onClick={()=>change([])}>پاک‌کردن انتخاب‌ها</button></div>
  </details></>:
  <ol className="vh-plan-workflow" aria-label="مراحل آماده‌سازی برنامه">{[{icon:BookOpen,title:'پرونده تحصیلی',desc:'چارت و درس‌های گذرانده'},{icon:LayoutGrid,title:'انتخاب درس و گروه',desc:'پیشنهادها، پیش‌نیازها و استادان'},{icon:CalendarDays,title:'برنامه هفتگی',desc:'بررسی تداخل و اولویت‌ها'}].map(({icon:Icon,title,desc},i)=><li key={title}><span className="vh-workflow-icon"><Icon size={21} aria-hidden="true"/></span><div><strong>{title}</strong><small>{desc}</small></div><span className="vh-workflow-index" aria-hidden="true">{fa(i+1)}</span></li>)}</ol>}
  <Link to={scheduleTarget} className="vh-preview-link">{demo?'مشاهده برنامه هفتگی':'شروع با اطلاعات تحصیلی خودت'} <ArrowLeft size={17} aria-hidden="true"/></Link>
 </div>;
}

/** Dedicated public schedule tour: same selected fixture and conflict state as the list. */
function WeekPreview({courses,conflictIds}:{courses:DemoCourse[];conflictIds:Set<string>}){
 const hour=(s:string)=>Number(s.split(':')[0]);
 return <section className="vh-week-preview" aria-label="جدول هفتگی تعاملی نمونه" data-public-tour="week">
  <h3>جدول هفتگی نمونه</h3><div className="vh-week-preview-grid">{DEMO_DAYS.map(day=>{
   const items=courses.filter(c=>c.day===day).sort((a,b)=>a.start.localeCompare(b.start));
   return <div key={day} className="vh-week-preview-day"><h4>{day}</h4>{items.length?<div className="vh-week-preview-slots">{items.map((c,i)=><article key={c.id} data-week-course={c.id} data-conflict={conflictIds.has(c.id)} style={{gridRow:(hour(c.start)-7)+' / '+(hour(c.end)-7),gridColumn:conflictIds.has(c.id)?(i%2+1):'1 / -1'}}><strong>{c.name}</strong><bdi dir="ltr">{c.start}–{c.end}</bdi>{conflictIds.has(c.id)&&<small>تداخل</small>}</article>)}</div>:<span className="vh-week-preview-empty">بدون کلاس</span>}</div>;
  })}</div>
 </section>;
}
