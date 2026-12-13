import React from 'react';
import {studentPointerHandlers} from '../../brand/student-pointer-motion';
import {Link} from 'react-router-dom';
import {BookOpen,CalendarDays,GraduationCap,Layers,ArrowLeft} from 'lucide-react';

const steps=[
  {icon:BookOpen,title:'شناخت مسیر',text:'چارت، سوابق و شرایط درس‌ها',to:'/help'},
  {icon:CalendarDays,title:'ساخت برنامه',text:'زمان‌بندی و تداخل کلاس‌ها',to:'/demo'},
  {icon:GraduationCap,title:'میز کار دانشجو',text:'تمرین جریان انتخاب واحد',to:'/demo/student'},
  {icon:Layers,title:'میز کار مدیر گروه',text:'بررسی محیط مدیریتی نمونه',to:'/demo/admin'},
] as const;
export function VahedchiJourneyMap(){
  return <section className="vc-journey" aria-labelledby="vc-journey-title">
    <div className="vc-journey-header"><div><p className="vc-quick-eyebrow">از برنامه تا دانشگاه</p><h2 id="vc-journey-title">هر قدم، یک مسیر روشن.</h2></div><p>همه مسیرها آزمایشی‌اند و به ثبت رسمی دانشگاه وصل نیستند.</p></div>
    <div className="vc-journey-grid">{steps.map(({icon:Icon,title,text,to},i)=><Link to={to} key={to} className="vc-journey-card" data-student-motion={to==="/demo/admin"?undefined:"card"} {...(to==="/demo/admin"?{}:studentPointerHandlers)}><span className="vc-journey-icon"><Icon size={28} aria-hidden="true"/></span><small>{['۰۱','۰۲','۰۳','۰۴'][i]}</small><h3>{title}</h3><p>{text}</p><span className="vc-journey-go">مشاهده <ArrowLeft size={17} aria-hidden="true"/></span></Link>)}</div>
  </section>;
}
