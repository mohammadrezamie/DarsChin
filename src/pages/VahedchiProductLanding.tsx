import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,BookOpen,CalendarDays,Check,ClipboardList,GraduationCap,LayoutGrid,ShieldCheck} from 'lucide-react';
import {VahedchiThemeControl} from '../brand/VahedchiThemeControl';
import {vahedchiCharacterReview} from '../brand/vahedchi-preview';
import {VahedchiMark} from '../brand/VahedchiMark';
import {scrollPreviewSection} from '../brand/preview-section-navigation';
import {publicDemoEnabled} from '../config/demo-availability';
import {DEMO_INITIAL_IDS,getSelectedCourses,getDemoTotalUnits,getDemoTimeConflicts} from '../demo/course-planner';

const VachiProductPortrait=React.lazy(()=>import('../brand/VachiProductPortrait'));
const fa=(n:number)=>n.toLocaleString('fa-IR');
const sample=getSelectedCourses(DEMO_INITIAL_IDS);
const studentTarget=(tab:string)=>publicDemoEnabled?'/demo/student?tab='+tab:'/register';
const capabilities=[
  {id:'passed',icon:BookOpen,title:'از سوابق شروع کن',description:'درس‌های گذرانده و چارت تحصیلی‌ات را یک‌جا مرور کن.'},
  {id:'recommendations',icon:LayoutGrid,title:'با آگاهی انتخاب کن',description:'پیشنهاد درس‌ها را با شرایط آموزشی خودت مقایسه کن.'},
  {id:'schedule',icon:CalendarDays,title:'ترمت را کنار هم بچین',description:'ساعت گروه‌ها، تداخل‌ها و برنامه هفتگی را بررسی کن.'},
] as const;
export function VahedchiProductLanding(){
  return <div dir="rtl" className="vh-home" data-product-design="vahedchi">
    <header className="vh-header">
      <div className="vh-header-inner">
        <Link to="/" className="vh-brand" aria-label="صفحه اصلی واحدچی"><VahedchiMark/><strong translate="no">واحدچی</strong></Link>
        <nav aria-label="ناوبری صفحه" className="vh-nav">
          <a href="#product" onClick={scrollPreviewSection}>امکانات</a>
          <a href="#education" onClick={scrollPreviewSection}>برای دانشگاه</a>
          <Link to="/help">راهنما</Link>
        </nav>
        <div className="vh-header-actions"><VahedchiThemeControl/><Link to="/login" className="vh-login">ورود</Link></div>
      </div>
    </header>
    <main>
      <section className="vh-hero" data-character-review={vahedchiCharacterReview?'true':undefined} aria-labelledby="vh-title">
        <div className="vh-hero-copy">
          <p className="vh-eyebrow"><span aria-hidden="true"/> برنامه‌ریزی تحصیلی، یکپارچه</p>
          <h1 id="vh-title">ترم بعدت را با خیال روشن بچین.</h1>
          <p className="vh-lead">از مرور چارت و درس‌های گذرانده تا انتخاب استاد و برنامه هفتگی؛ همه در یک فضای منظم، برای تصمیم‌های بهتر.</p>
          <div className="vh-hero-actions"><Link to={publicDemoEnabled?'/demo/student':'/register'} className="vh-primary">شروع برنامه‌ریزی <ArrowLeft size={20} aria-hidden="true"/></Link><a href="#product" className="vh-secondary" onClick={scrollPreviewSection}>آشنایی با واحدچی</a></div>
          <p className="vh-hero-note"><ShieldCheck size={17} aria-hidden="true"/> {publicDemoEnabled?'دموی رایگان با داده نمونه؛ بدون ثبت رسمی دانشگاه.':'نتیجه به اطلاعات و قوانین معتبر دانشگاه وابسته است.'}</p>
        </div>
        <div className="vh-product-visual" aria-label="نمونه واقعی برنامه‌ریز دانشجویی">
          {vahedchiCharacterReview&&<React.Suspense fallback={<div className="vh-vachi-review-placeholder" aria-hidden="true"/>}><VachiProductPortrait/></React.Suspense>}
          <div className="vh-preview">
            <div className="vh-preview-top"><div><p>میز کار دانشجو</p><h2>برنامه ترم من</h2></div><span className="vh-sample-tag">داده نمونه</span></div>
            <div className="vh-preview-metrics">
              <div><span>واحدهای انتخاب‌شده</span><strong>{fa(getDemoTotalUnits(DEMO_INITIAL_IDS))} <small>واحد</small></strong></div>
              <div><span>تداخل زمانی نمونه</span><strong>{fa(getDemoTimeConflicts(DEMO_INITIAL_IDS).length)}</strong></div>
            </div>
            <div className="vh-preview-list"><h3><CalendarDays size={18} aria-hidden="true"/> کلاس‌های انتخاب‌شده</h3>
              {sample.map(c=><div className="vh-preview-course" key={c.id}><span className="vh-course-icon"><Check size={18} aria-hidden="true"/></span><div><strong>{c.name}</strong><span>{c.day} · {fa(c.units)} واحد</span></div><time dir="ltr">{c.start}–{c.end}</time></div>)}
            </div>
            <Link to={studentTarget('schedule')} className="vh-preview-link">مشاهده برنامه هفتگی <ArrowLeft size={17} aria-hidden="true"/></Link>
          </div>
          <p className="vh-visual-caption">نمای نمونه بر اساس داده‌های آزمایشی؛ نه تأیید مجاز بودن انتخاب واحد.</p>
        </div>
      </section>
      <section id="product" className="vh-section" aria-labelledby="vh-product-title">
        <div className="vh-section-intro"><p className="vh-eyebrow">یک مسیر، از ابتدا تا انتها</p><h2 id="vh-product-title">ترم را مرحله‌به‌مرحله آماده کن.</h2><p>به جای جابه‌جایی بین فایل‌ها و جدول‌های پراکنده، اطلاعات ضروری را کنار هم ببین.</p></div>
        <div className="vh-capabilities">{capabilities.map(({id,icon:Icon,title,description})=><article key={id}><div className="vh-cap-top"><Icon size={28} aria-hidden="true"/></div><h3>{title}</h3><p>{description}</p><Link to={studentTarget(id)}>مشاهده بخش <ArrowLeft size={17} aria-hidden="true"/></Link></article>)}</div>
      </section>
      <section id="education" className="vh-education" aria-labelledby="vh-education-title">
        <div><p className="vh-eyebrow">برای تیم آموزشی</p><h2 id="vh-education-title">تصمیم‌گیری آموزشی،<br/> با اطلاعات منظم.</h2><p>مدیران گروه و تیم آموزش می‌توانند در محدوده دسترسی خود، نیازسنجی، چارت و اطلاعات ارائه درس‌ها را مدیریت کنند.</p><Link to={publicDemoEnabled?'/demo/admin':'/login'} className="vh-secondary">{publicDemoEnabled?'مشاهده محیط مدیریت نمونه':'ورود به سامانه'} <ArrowLeft size={18} aria-hidden="true"/></Link></div>
        <div className="vh-education-list">{[{icon:ClipboardList,title:'نیازسنجی ترم آینده',desc:'مرور درخواست‌ها و گزارش‌های گروه'},{icon:GraduationCap,title:'چارت و قوانین آموزشی',desc:'تعریف و بررسی ساختار آموزشی'},{icon:CalendarDays,title:'مدیریت ارائه درس‌ها',desc:'مرور گروه‌های ارائه‌شده و برنامه‌ها'}].map(({icon:Icon,title,desc})=><div key={title}><Icon size={24} aria-hidden="true"/><span><strong>{title}</strong><small>{desc}</small></span></div>)}</div>
      </section>
      <section className="vh-close"><h2>برای ترم بعد آماده‌ای؟</h2><Link to={publicDemoEnabled?'/demo/student':'/register'} className="vh-primary">شروع برنامه‌ریزی <ArrowLeft size={20} aria-hidden="true"/></Link></section>
    </main>
  </div>;
}
