import React,{useState} from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays,CheckCircle2,AlertTriangle,ArrowLeft } from 'lucide-react';
import { DEMO_COURSES, getDemoTimeConflicts, getDemoTotalUnits, getSelectedCourses } from '../../demo/course-planner';

const choices=DEMO_COURSES.filter(c=>['math2','circuits','physics','logic'].includes(c.id));
const initial=['math2','physics'];
const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
export function VahedchiQuickPlan(){
  const [selected,setSelected]=useState<string[]>(initial);
  const courses=getSelectedCourses(selected),conflicts=getDemoTimeConflicts(selected);
  return <section className="vc-quick-plan" aria-labelledby="vc-quick-heading">
    <div className="vc-quick-head">
      <span className="vc-quick-icon"><CalendarDays size={24} aria-hidden="true"/></span>
      <div><p className="vc-quick-eyebrow">آزمایش تعاملی · دادهٔ نمونه</p><h2 id="vc-quick-heading">یک ترم کوچولو بچین!</h2></div>
      <strong className="vc-unit-pill">{fa(getDemoTotalUnits(selected))} واحد</strong>
    </div>
    <div className="vc-course-choices" aria-label="درس‌های نمونه">
      {choices.map(c=><button type="button" key={c.id} aria-pressed={selected.includes(c.id)} onClick={()=>setSelected(old=>old.includes(c.id)?old.filter(id=>id!==c.id):[...old,c.id])}>
        <strong>{c.name}</strong><small>{c.day} · <span dir="ltr">{c.start}–{c.end}</span></small>
      </button>)}
    </div>
    <div className="vc-quick-status" role="status" data-conflict={conflicts.length>0}>
      {conflicts.length>0?<><AlertTriangle size={17} aria-hidden="true"/><span>{fa(conflicts.length)} تداخل زمانی · {conflicts.map(c=>c.first.name+' و '+c.second.name).join('، ')}</span></>:<><CheckCircle2 size={17} aria-hidden="true"/><span>{fa(courses.length)} درس · بدون تداخل زمانی در این نمونه</span></>}
    </div>
    <p className="vc-quick-note">فقط تداخل ساعت بررسی می‌شود؛ مجاز بودن درس‌ها یا ثبت دانشگاه تأیید نمی‌شود.</p>
    <Link to="/demo" className="vc-quick-link">برنامه‌ریز کامل <ArrowLeft size={16} aria-hidden="true"/></Link>
  </section>;
}
