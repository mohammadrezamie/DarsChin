import React,{useEffect,useRef} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ArrowLeft,ArrowUpLeft,BookOpen,CalendarDays,ClipboardList,GraduationCap,Layers3,ShieldCheck,Building2,GitBranch,CheckCircle2} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {VahedchiMark} from '../brand/VahedchiMark';
import {publicProductPages} from '../brand/public-product-pages';
import {PrerequisiteExample,ConflictExample} from '../brand/PublicProductExamples';
import {AcademicRecordTour,GroupComparisonTour,RegistrationQueueTour,UniversityDemandTour} from '../brand/PublicProductTours';
import {VahedchiLandingPlanner} from '../brand/VahedchiLandingPlanner';
import {publicDemoEnabled} from '../config/demo-availability';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';

const content={
 '/features':{title:'هر مرحله از انتخاب واحد، یک ابزار روشن',lead:'از بررسی چارت و سوابق تا مقایسه گروه‌ها، زمان‌بندی و صف ثبت؛ مسیر کامل را یک‌جا بشناس.'},
 '/features/academic-record':{title:'مسیر تحصیلی‌ات را روشن کن',lead:'درس‌های گذرانده، چارت و درس‌های باقی‌مانده را پیش از انتخاب ترم مرور کن. هر نتیجه به اعتبار سوابق و مقررات بستگی دارد.'},
 '/features/prerequisites':{title:'بدان چرا یک درس قابل انتخاب است',lead:'پیش‌نیاز، هم‌نیاز، سوابق و شرایط آموزشی در کنار هم بررسی می‌شوند؛ دلیل نتیجه را ببین و موارد مبهم را پیگیری کن.'},
 '/features/recommendations':{title:'درس و استاد را آگاهانه انتخاب کن',lead:'پیشنهادها، گروه‌های ارائه‌شده، ساعت‌ها و گزینه‌های جایگزین را بررسی کن و اولویت‌های خودت را برای ثبت دستی آماده کن.'},
 '/features/schedule':{title:'قبل از ثبت، تداخل‌ها را پیدا کن',lead:'برنامه هفتگی و زمان امتحان را کنار هم مرور کن. هم‌پوشانی ساعت‌ها را ببین و گروه‌های جایگزین را بررسی کن.'},
 '/features/registration':{title:'قبل از ورود به معیار، صف ثبت را آماده کن',lead:'ترتیب درس‌ها، گروه‌های اول و جایگزین را از قبل مشخص کن. ثبت نهایی همچنان در سامانه رسمی دانشگاه انجام می‌شود.'},
 '/for-universities':{title:'ترم آینده، از نگاه تیم آموزش',lead:'مدیران گروه و تیم آموزش در محدوده دسترسی خود می‌توانند اطلاعات چارت، نیازسنجی و ارائه درس را سازمان‌دهی کنند.'},
 '/about':{title:'چرا واحدچی را ساختیم؟',lead:'انتخاب واحد نباید با جست‌وجوی پراکنده در چارت‌ها، فهرست کلاس‌ها و ساعت امتحان شروع شود. واحدچی را برای روشن‌تر کردن همین مسیر ساختیم.'},
} as const;
type PagePath=keyof typeof content;
const features=[
 {path:'/features/academic-record',icon:BookOpen,title:'پرونده و سوابق تحصیلی',body:'درس‌های گذرانده و مسیر باقی‌مانده را مرور کن.'},
 {path:'/features/prerequisites',icon:GitBranch,title:'پیش‌نیاز و شرایط آموزشی',body:'دلیل قابل انتخاب بودن یا نیاز به بررسی یک درس را ببین.'},
 {path:'/features/recommendations',icon:BookOpen,title:'پیشنهاد درس و انتخاب استاد',body:'گروه‌های مختلف، اولویت‌ها و جایگزین‌ها را مقایسه کن.'},
 {path:'/features/schedule',icon:CalendarDays,title:'برنامه هفتگی و تداخل‌سنج',body:'زمان کلاس‌ها و امتحان را در یک مسیر قابل بازبینی مرور کن.'},
 {path:'/features/registration',icon:ClipboardList,title:'صف ثبت و اولویت‌ها',body:'ترتیب انتخاب و گروه‌ها را برای ثبت دستی آماده کن.'},
 {path:'/for-universities',icon:GraduationCap,title:'ابزارهای تیم آموزش',body:'نیازسنجی، چارت و مدیریت ارائه دروس در محدوده دسترسی.'},
] as const;
function FeatureCards(){return <div className="vh-public-cards">{features.map(({path,icon:Icon,title,body})=><Link key={path} to={path}><Icon size={28} aria-hidden="true"/><h2>{title}</h2><p>{body}</p><span>معرفی ابزار <ArrowUpLeft size={17} aria-hidden="true"/></span></Link>)}</div>}
export function VahedchiPublicPage(){
 const {pathname}=useLocation(),{user,isLoading}=useAuth();
 const entry=landingEntry(publicDemoEnabled,user,isLoading);
 const main=useRef<HTMLElement>(null);
 const page=content[pathname as PagePath]??content['/features'];
 const HeroIcon=features.find(f=>f.path===pathname)?.icon??Layers3;
 useEffect(()=>{window.scrollTo(0,0);main.current?.focus({preventScroll:true});},[pathname]);
 return <div dir="rtl" lang="fa" className="vh-home vh-rebuild vh-public-page" data-public-product-page={pathname}>
  <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
  <main id="vh-main" ref={main} tabIndex={-1}>
   <nav className="vh-public-breadcrumb" aria-label="مسیر صفحه"><Link to="/">صفحه اصلی</Link><span aria-hidden="true">/</span><span>{publicProductPages.find(p=>p.path===pathname)?.label}</span></nav>
   <section className="vh-public-title" data-public-tone={pathname==='/about'?'story':'feature'}><div><h1>{page.title}</h1><p>{page.lead}</p><Link className="vh-primary" to={pathname==='/for-universities'?entry.education:entry.start}>{pathname==='/for-universities'?'ورود به محیط آموزش':entry.label}<ArrowLeft size={19} aria-hidden="true"/></Link></div><div className="vh-public-title-art">{pathname==='/about'?<VahedchiMark/>:<HeroIcon aria-hidden="true"/>}<span>{pathname==='/about'?'از تکین‌پرو، برای دانشجو':publicProductPages.find(p=>p.path===pathname)?.label}</span></div></section>
   {pathname==='/features'&&<><FeatureCards/><section className="vh-public-split"><div><h2>از سوابق تا برنامه</h2><p>نمونه‌ها را امتحان کن و برای دیدن جزئیات به صفحه هر ابزار برو.</p><Link className="vh-secondary" to="/features/academic-record">پرونده تحصیلی <ArrowLeft size={18} aria-hidden="true"/></Link></div><AcademicRecordTour/></section><div className="vh-proof-grid"><PrerequisiteExample/><ConflictExample/></div></>}
   {pathname==='/features/academic-record'&&<section className="vh-public-split"><div><h2>پیش از انتخاب درس، مسیرت را مرور کن</h2><p>این مثال کوچک نشان می‌دهد علامت‌گذاری درس‌های گذرانده چطور تصویر مسیر تحصیلی را روشن می‌کند. در میز کار واقعی، چارت و سوابق معتبر مبنای بررسی‌اند.</p><Link className="vh-secondary" to={entry.student('passed')}>بررسی سوابق من <ArrowLeft size={18} aria-hidden="true"/></Link></div><AcademicRecordTour/></section>}
   {pathname==='/features/prerequisites'&&<section className="vh-public-split"><div><h2>از شرط تا دلیل نتیجه</h2><p>سوابق درس‌های گذرانده، چارت متناسب با رشته و ورودی و شروط ثبت‌شده، مبنای بررسی هستند. واحدچی جایگزین تصمیم نهایی دانشگاه نیست.</p><ul><li>پیش‌نیاز و هم‌نیاز</li><li>شرایط واحدهای گذرانده</li><li>دلیل وضعیت و موارد نیازمند بررسی آموزش</li></ul><Link className="vh-secondary" to={entry.student('passed')}>بررسی سوابق تحصیلی <ArrowLeft size={18} aria-hidden="true"/></Link></div><PrerequisiteExample/></section>}
   {pathname==='/features/recommendations'&&<><section className="vh-public-split"><div><h2>از پیشنهاد درس تا صف ثبت</h2><p>پیشنهادها را با شرایط آموزشی و گروه‌های واقعی مقایسه کن. اولویت و جایگزین‌ها به انتخاب تو وابسته‌اند؛ هیچ درسی خودکار ثبت نمی‌شود.</p><Link className="vh-secondary" to={entry.student('recommendations')}>مشاهده پیشنهادها <ArrowLeft size={18} aria-hidden="true"/></Link></div><ol className="vh-public-steps">{[{icon:BookOpen,title:'مرور چارت و درس‌ها',body:'بررسی شرایط و سوابق'},{icon:Layers3,title:'مقایسه گروه و استاد',body:'ساعت، گروه و گزینه‌های جایگزین'},{icon:ClipboardList,title:'مرتب‌سازی اولویت‌ها',body:'آماده‌سازی کدها برای ثبت دستی'}].map(({icon:Icon,title,body})=><li key={title}><Icon size={25} aria-hidden="true"/><div><strong>{title}</strong><p>{body}</p></div></li>)}</ol></section><section className="vh-public-split"><div><h2>استاد و زمان مناسب‌تر را مقایسه کن</h2><p>با تغییر گروه فرضی، وضعیت هم‌پوشانی زمان کلاس را ببین. انتخاب واقعی و شرایط آموزشی مستقل‌اند.</p></div><GroupComparisonTour/></section><Link className="vh-secondary" to="/features/registration">مرحله بعد: صف ثبت دستی <ArrowLeft size={18} aria-hidden="true"/></Link></>}
   {pathname==='/features/schedule'&&<><section className="vh-public-split"><div><h2>هم‌پوشانی را خودت امتحان کن</h2><p>زمان مشترک دو کلاس در نمونه مشخص است. با برداشتن یکی از گزینه‌ها، نتیجه دوباره محاسبه می‌شود. در حساب واقعی، اطلاعات کلاس و امتحان از داده‌های معتبر بررسی می‌شوند.</p></div><ConflictExample/></section><section className="vh-public-split vh-public-wide"><div><h2>نمای برنامه‌ریز</h2><p>درس‌ها و گروه‌ها را مرور کن و برنامهٔ ترم را پیش از ثبت نهایی آماده کن.</p></div><VahedchiLandingPlanner demo={publicDemoEnabled} scheduleTarget={entry.student('schedule')} showWeekGrid/></section></>}
   {pathname==='/features/registration'&&<section className="vh-public-split"><div><h2>اولویت‌ها را قبل از ثبت مشخص کن</h2><p>در این نمونه ترتیب درس‌ها را تغییر بده و موارد بررسی‌شده را علامت بزن. در میز کار واقعی، شرایط آموزشی، گروه‌های جایگزین و وضعیت آمادگی ثبت بررسی می‌شوند؛ این نمایش ساده آن قوانین را جایگزین نمی‌کند.</p><Link className="vh-secondary" to={entry.student('registration')}>مشاهده صف ثبت <ArrowLeft size={18} aria-hidden="true"/></Link></div><RegistrationQueueTour/></section>}
   {pathname==='/for-universities'&&<><section className="vh-public-split"><div><h2>سه مسیر برای برنامه‌ریزی آموزشی</h2><p>محدوده رشته، مقطع و ورودی و مجوزهای هر کاربر تعیین می‌کند چه اطلاعاتی قابل مشاهده و مدیریت هستند.</p></div><ol className="vh-public-steps">{[{icon:ClipboardList,title:'نیازسنجی ترم',body:'مرور درخواست‌ها و گزارش‌ها'},{icon:GraduationCap,title:'چارت و شرایط درس‌ها',body:'تعریف ساختار آموزشی و شرایط ثبت‌شده'},{icon:CalendarDays,title:'ارائه دروس',body:'بررسی گروه‌ها و زمان‌بندی'}].map(({icon:Icon,title,body})=><li key={title}><Icon size={25} aria-hidden="true"/><div><strong>{title}</strong><p>{body}</p></div></li>)}</ol></section><section className="vh-public-split"><div><h2>درخواست‌ها را به تفکیک ورودی ببین</h2><p>در این مثال می‌توان گزارش نیازسنجی را بر اساس ورودی مرور کرد؛ داده و مجوز واقعی در محیط آموزش تعیین می‌شود.</p></div><UniversityDemandTour/></section></>}
   {pathname==='/about'&&<><section className="vh-public-split"><div><h2>از یک نیاز دانشجویی تا یک محصول</h2><p>هدف ما این است که دانشجو پیش از ورود به سامانه رسمی، تصویری روشن از درس‌ها، پیش‌نیازها و برنامه‌اش داشته باشد و تیم آموزش بتواند با اطلاعات منظم‌تر برای ترم آینده برنامه‌ریزی کند.</p><p>واحدچی پروژه‌ای خودجوش از تکین‌پرو است؛ ایده‌ای که از علاقه به حل یک مسئلهٔ واقعی دانشجویی شکل گرفت و با هدف ساخت یک راهکار کاربردی برای دانشگاه توسعه می‌یابد.</p></div><div className="vh-company-profile"><Building2 size={36} aria-hidden="true"/><h2>تکین نوآوران آینده</h2><p>مجموعه‌ای برای توسعه راهکارها و محصولات دیجیتال. تکین‌پرو مسیر معرفی و اجرای پروژه‌ها و خدمات تخصصی این مجموعه است.</p><a className="vh-secondary" href="https://tnacompany.ir/" target="_blank" rel="noopener noreferrer">وب‌سایت رسمی شرکت <ArrowUpLeft size={18} aria-hidden="true"/></a></div></section><section className="vh-public-split"><div><h2>اصول ما</h2><p>تصمیم آگاهانه، احترام به اطلاعات دانشجویان و تفکیک برنامه‌ریزی از ثبت رسمی دانشگاه.</p></div><ol className="vh-public-steps">{['شفافیت دلیل و شرایط انتخاب','کنترل انتخاب‌ها در دست دانشجو','دسترسی متناسب با مسئولیت آموزشی'].map(title=><li key={title}><CheckCircle2 aria-hidden="true"/><strong>{title}</strong></li>)}</ol></section></>}
   <aside className="vh-public-boundary"><ShieldCheck size={24} aria-hidden="true"/><p>واحدچی ابزار برنامه‌ریزی و تصمیم‌گیری است؛ ثبت نهایی و اعتبار رسمی انتخاب واحد در سامانه دانشگاه تعیین می‌شود.</p></aside>
   {pathname!=='/features'&&<Link className="vh-secondary" to="/features">همه امکانات واحدچی <ArrowLeft size={18} aria-hidden="true"/></Link>}
  </main>
 </div>;
}
