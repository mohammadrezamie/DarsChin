import React,{useEffect,useRef} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowLeft,ArrowUpLeft,BookOpen,CalendarDays,ClipboardList,GraduationCap,Layers3,GitBranch} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {publicDemoEnabled} from '../config/demo-availability';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';
import {COMPANY_WEBSITE,COMPANY_NAME_FA} from '../components/SiteFooter';

const studentTools=[
 {icon:BookOpen,title:'پرونده و چارت تحصیلی',desc:'درس‌های گذرانده و باقی‌مانده را بر اساس چارت خود مرور کن.',tab:'passed'},
 {icon:GitBranch,title:'شرایط انتخاب درس',desc:'پیش‌نیاز، هم‌نیاز و دلیل وضعیت هر درس را بررسی کن.',tab:'recommendations'},
 {icon:Layers3,title:'درس و استاد',desc:'گروه‌های ارائه‌شده و گزینه‌های جایگزین را با هم مقایسه کن.',tab:'offerings'},
 {icon:CalendarDays,title:'برنامه هفتگی و امتحان',desc:'زمان کلاس‌ها و امتحان‌ها را کنار هم ببین و تداخل‌ها را بررسی کن.',tab:'schedule'},
 {icon:ClipboardList,title:'صف ثبت در معیار',desc:'اولویت‌ها و کدهای درس را برای ثبت دستی آماده کن.',tab:'registration'},
] as const;
const educationTools=[
 {icon:ClipboardList,title:'نیازسنجی ترم آینده',desc:'درخواست‌های دانشجویان را بر اساس محدوده و ورودی بررسی کن.',tab:'demand'},
 {icon:GraduationCap,title:'چارت و قوانین آموزشی',desc:'ساختار آموزشی رشته و ورودی و شرایط ثبت‌شدهٔ درس‌ها را مدیریت کن.',tab:'curricula'},
 {icon:CalendarDays,title:'مدیریت ارائهٔ دروس',desc:'گروه‌ها، استادان و برنامهٔ ارائه را در محدودهٔ دسترسی مرور کن.',tab:'offerings'},
] as const;
export function VahedchiPublicPage(){
 const {pathname}=useLocation(),{user,isLoading}=useAuth(),entry=landingEntry(publicDemoEnabled,user,isLoading),main=useRef<HTMLElement>(null);
 useEffect(()=>{window.scrollTo(0,0);main.current?.focus({preventScroll:true});},[pathname]);
 return <div dir="rtl" lang="fa" className="vh-home vh-rebuild vh-public-page vh-clean-public" data-public-product-page={pathname}>
  <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
  <main id="vh-main" ref={main} tabIndex={-1}>
   {pathname==='/features'?<>
    <div className="vh-clean-title"><h1>امکانات واحدچی</h1><p>از بررسی چارت تا آماده‌سازی انتخاب واحد؛ ابزارهای موردنیاز دانشجو در یک مسیر.</p></div>
    <section className="vh-clean-tools" aria-label="ابزارهای دانشجو">{studentTools.map(({icon:Icon,title,desc,tab})=><article key={tab}><Link className="vh-public-tool-link" to={entry.student(tab)} aria-label={'ورود به '+title}><span className="vh-public-tool-icon"><Icon size={26} aria-hidden="true"/></span><div><h2>{title}</h2><p>{desc}</p></div><span className="vh-public-tool-arrow"><ArrowLeft size={20} aria-hidden="true"/></span></Link></article>)}</section>
    <Link className="vh-primary" to={entry.start}>{entry.label}<ArrowLeft size={19} aria-hidden="true"/></Link>
   </>:pathname==='/for-universities'?<>
    <div className="vh-clean-title"><h1>واحدچی برای دانشگاه‌ها</h1><p>ابزارهای مدیران گروه و تیم آموزش برای برنامه‌ریزی ترم، متناسب با سطح دسترسی.</p></div>
    <section className="vh-clean-tools" aria-label="ابزارهای آموزش">{educationTools.map(({icon:Icon,title,desc,tab})=>{const target=entry.educationTask(tab);return <article key={tab}>{target?<Link className="vh-public-tool-link" to={target} aria-label={'ورود به '+title}><span className="vh-public-tool-icon"><Icon size={26} aria-hidden="true"/></span><div><h2>{title}</h2><p>{desc}</p></div><span className="vh-public-tool-arrow"><ArrowLeft size={20} aria-hidden="true"/></span></Link>:<div className="vh-public-tool-static"><span className="vh-public-tool-icon"><Icon size={26} aria-hidden="true"/></span><div><h2>{title}</h2><p>{desc}</p></div></div>}</article>})}</section>
    <Link className="vh-primary" to={entry.education}>ورود به محیط آموزش <ArrowLeft size={19} aria-hidden="true"/></Link>
   </>:<>
    <div className="vh-clean-title"><h1>درباره واحدچی</h1><p>از یک مسئلهٔ دانشجویی تا ساخت یک راهکار کاربردی.</p></div>
    <article className="vh-clean-about"><h2>چرا واحدچی را ساختیم؟</h2><p>هنگام انتخاب واحد، بررسی چارت، پیش‌نیازها و ساعت کلاس‌ها از منابع پراکنده دشوار است. واحدچی را ساختیم تا دانشجو بتواند پیش از ثبت رسمی، انتخاب‌هایش را در یک محیط منظم بررسی کند و تیم آموزش نیز ابزارهای مناسب برنامه‌ریزی ترم را در اختیار داشته باشد.</p><h2>تکین‌پرو</h2><p>واحدچی پروژه‌ای خودجوش از تکین‌پرو، مجموعهٔ پروژه‌ها و خدمات تخصصی شرکت {COMPANY_NAME_FA} است. این محصول با علاقه به حل یک مسئلهٔ واقعی دانشجویی شکل گرفته و در مسیر توسعه قرار دارد.</p><a className="vh-secondary" href={COMPANY_WEBSITE} target="_blank" rel="noopener noreferrer">وب‌سایت شرکت <ArrowUpLeft size={18} aria-hidden="true"/></a></article>
   </>}
  </main>
 </div>;
}
