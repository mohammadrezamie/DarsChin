import React from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowLeft,ArrowUpLeft,CalendarDays,ClipboardList,GraduationCap,type LucideIcon} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {VahedchiPublicMain} from '../brand/VahedchiPublicMain';
import {publicDemoEnabled} from '../config/demo-availability';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';
import {COMPANY_WEBSITE,COMPANY_NAME_FA} from '../components/SiteFooter';

import {semesterStages,studentTools} from '../brand/public-student-journey';
import '../brand/public-journey.css';

const educationTools=[
 {icon:ClipboardList,title:'نیازسنجی ترم آینده',desc:'درخواست‌های دانشجویان را بر اساس محدوده و ورودی بررسی کن.',tab:'demand'},
 {icon:GraduationCap,title:'چارت و قوانین آموزشی',desc:'ساختار آموزشی رشته و ورودی و شرایط ثبت‌شدهٔ درس‌ها را مدیریت کن.',tab:'curricula'},
 {icon:CalendarDays,title:'مدیریت ارائهٔ دروس',desc:'گروه‌ها، استادان و برنامهٔ ارائه را در محدودهٔ دسترسی مرور کن.',tab:'offerings'},
] as const;
function PublicTaskRow({icon:Icon,title,desc,target,step,id}:{icon:LucideIcon;title:string;desc:string;target:string|null;step?:number;id:string}){
 const content=<><span className="vh-public-tool-icon"><Icon size={26} aria-hidden="true"/></span><div className="vh-tool-copy">{step!==undefined&&<span className="vh-tool-step" aria-hidden="true">گام {step.toLocaleString('fa-IR')}</span>}{step!==undefined?<h3>{title}</h3>:<h2>{title}</h2>}<p>{desc}</p></div></>;
 return <article data-public-task={id} data-task-available={target?'true':'false'}>{target?<Link className="vh-public-tool-link" to={target} aria-label={'ورود به '+title}>{content}<span className="vh-public-tool-arrow"><ArrowLeft size={20} aria-hidden="true"/></span></Link>:<div className="vh-public-tool-static">{content}</div>}</article>;
}
export function VahedchiPublicPage(){
 const {pathname}=useLocation(),{user,isLoading}=useAuth(),entry=landingEntry(publicDemoEnabled,user,isLoading);
 return <div dir="rtl" lang="fa" className="vh-home vh-rebuild vh-public-page vh-clean-public" data-public-product-page={pathname}>
  <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
  <VahedchiPublicMain>
   {pathname==='/features'?<>
    <div className="vh-clean-title"><h1 id="vh-title">امکانات واحدچی</h1><p>از بررسی چارت تا آماده‌سازی انتخاب واحد؛ ابزارهای موردنیاز دانشجو در یک مسیر.</p></div>
    <div className="vh-public-stage-list" aria-label="مسیر برنامه‌ریزی دانشجو">{semesterStages.map((stage,ordinal)=><section key={stage.id} className="vh-public-stage-group" data-public-task-stage={stage.id} aria-labelledby={'vh-stage-'+stage.id}><div className="vh-public-stage-heading"><span aria-hidden="true">{(ordinal+1).toLocaleString('fa-IR')}</span><h2 id={'vh-stage-'+stage.id}>{stage.title}</h2></div><ol className="vh-clean-tools vh-journey-list" role="list" aria-label={stage.title}>{studentTools.filter(tool=>tool.stage===stage.id).map(tool=>{const step=studentTools.indexOf(tool)+1;return <li key={tool.tab} data-student-step={step}><PublicTaskRow icon={tool.icon} title={tool.title} desc={tool.desc} id={tool.tab} step={step} target={entry.studentTask(tool.tab)}/></li>})}</ol></section>)}</div>
    {!entry.studentTask('passed')&&<p className="vh-public-access-note">دسترسی مستقیم به ابزارها پس از ورود به میز کار دانشجویی فراهم می‌شود.</p>}
    <Link className="vh-primary" to={entry.start}>{entry.label}<ArrowLeft size={19} aria-hidden="true"/></Link>
   </>:pathname==='/for-universities'?<>
    <div className="vh-clean-title"><h1 id="vh-title">واحدچی برای دانشگاه‌ها</h1><p>ابزارهای مدیران گروه و تیم آموزش برای برنامه‌ریزی ترم، متناسب با سطح دسترسی.</p></div>
    <section className="vh-clean-tools vh-education-tools vh-education-directory" aria-label="ابزارهای آموزش">{educationTools.map(tool=><PublicTaskRow key={tool.tab} icon={tool.icon} title={tool.title} desc={tool.desc} id={tool.tab} target={entry.educationTask(tool.tab)}/>)}</section>
    {!educationTools.some(tool=>entry.educationTask(tool.tab))&&<p className="vh-public-access-note">ابزارهای آموزش تنها در محدودهٔ دسترسی حساب کاربری مجاز فعال می‌شوند.</p>}
    <Link className="vh-primary" to={entry.education}>ورود به محیط آموزش <ArrowLeft size={19} aria-hidden="true"/></Link>
   </>:<>
    <div className="vh-clean-title"><h1 id="vh-title">درباره واحدچی</h1><p>از یک مسئلهٔ دانشجویی تا ساخت یک راهکار کاربردی.</p></div>
    <article className="vh-clean-about"><section><h2>چرا واحدچی را ساختیم؟</h2><p>هنگام انتخاب واحد، بررسی چارت، پیش‌نیازها و ساعت کلاس‌ها از منابع پراکنده دشوار است. واحدچی را ساختیم تا دانشجو بتواند پیش از ثبت رسمی، انتخاب‌هایش را در یک محیط منظم بررسی کند و تیم آموزش نیز ابزارهای مناسب برنامه‌ریزی ترم را در اختیار داشته باشد.</p></section><section><h2>تکین‌پرو</h2><p>واحدچی پروژه‌ای خودجوش از تکین‌پرو، مجموعهٔ پروژه‌ها و خدمات تخصصی شرکت {COMPANY_NAME_FA} است. این محصول با علاقه به حل یک مسئلهٔ واقعی دانشجویی شکل گرفته و در مسیر توسعه قرار دارد.</p><a className="vh-secondary" href={COMPANY_WEBSITE} target="_blank" rel="noopener noreferrer">وب‌سایت شرکت <ArrowUpLeft size={18} aria-hidden="true"/></a></section></article>
   </>}
  </VahedchiPublicMain>
 </div>;
}
