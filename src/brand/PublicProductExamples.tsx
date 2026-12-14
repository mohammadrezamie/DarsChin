import React,{useState} from 'react';
import {ArrowDown,CheckCircle2,Lock,AlertTriangle,Clock3} from 'lucide-react';
import {DEMO_COURSES,getDemoTimeConflicts} from '../demo/course-planner';

/** Fictional teaching example: never represents an actual curriculum decision. */
export function PrerequisiteExample(){
 const [passed,setPassed]=useState(true);
 return <figure className="vh-proof" data-public-proof="prerequisite">
  <figcaption><strong>از پیش‌نیاز تا درس بعدی</strong><small>مثال آموزشی فرضی</small></figcaption>
  <div className="vh-proof-node" data-state={passed?'clear':'blocked'}><div><small>درس پیش‌نیاز</small><strong>ریاضی ۱</strong></div>{passed?<CheckCircle2 aria-hidden="true"/>:<Lock aria-hidden="true"/>}<span>{passed?'گذرانده شده':'هنوز گذرانده نشده'}</span></div>
  <div className="vh-proof-connector"><ArrowDown aria-hidden="true"/> پیش‌نیاز</div>
  <div className="vh-proof-node" data-state={passed?'clear':'blocked'}><div><small>درس بعدی</small><strong>ریاضی ۲</strong></div>{passed?<CheckCircle2 aria-hidden="true"/>:<Lock aria-hidden="true"/>}<span>{passed?'شرط نمونه برقرار است':'شرط نمونه برقرار نیست'}</span></div>
  <label className="vh-proof-toggle"><input type="checkbox" checked={passed} onChange={e=>setPassed(e.currentTarget.checked)}/> در این مثال ریاضی ۱ را گذرانده‌ام</label>
  <p role="status">{passed?'فقط شرط فرضی پیش‌نیاز برقرار است.':'در این مثال باید ابتدا شرط پیش‌نیاز بررسی شود.'} نتیجهٔ واقعی به چارت، ورودی و مقررات معتبر بستگی دارد.</p>
 </figure>;
}
export function ConflictExample(){
 const [include,setInclude]=useState(true);
 const ids=include?['math2','circuits']:['math2'];
 const courses=DEMO_COURSES.filter(c=>ids.includes(c.id));
 const conflict=getDemoTimeConflicts(ids).length>0;
 return <figure className="vh-proof" data-public-proof="conflict">
  <figcaption><strong>دو کلاس، یک بازهٔ مشترک</strong><small>برنامهٔ نمونه شنبه</small></figcaption>
  <div className="vh-conflict-axis" dir="ltr"><span>08:00</span><span>09:00</span><span>10:00</span><span>11:00</span></div>
  {courses.map(c=><div key={c.id} className="vh-conflict-row"><strong>{c.name}</strong><div className="vh-conflict-track" dir="ltr"><span data-conflict={conflict} style={{gridColumn:c.id==='math2'?'1 / 3':'2 / 4'}}><bdi>{c.start}–{c.end}</bdi></span></div></div>)}
  <label className="vh-proof-toggle"><input type="checkbox" checked={include} onChange={e=>setInclude(e.currentTarget.checked)}/> مدارهای الکتریکی ۱ در برنامه باشد</label>
  <p className="vh-proof-result" data-state={conflict?'blocked':'clear'} role="status">{conflict?<AlertTriangle size={20} aria-hidden="true"/>:<Clock3 size={20} aria-hidden="true"/>}{conflict?'تداخل نمونه: ساعت ۰۹ تا ۱۰ شنبه':'در این نمونه تداخل ساعت کلاس شناسایی نشد.'}</p>
  <p>این مثال از داده‌های ساختگی برنامه‌ریز محاسبه می‌شود؛ برنامه یا حساب تو تغییر نمی‌کند.</p>
 </figure>;
}
