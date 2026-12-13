import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,BookOpen,CalendarDays,ClipboardList,GraduationCap,LayoutGrid,ShieldCheck,ArrowUpLeft,ChevronDown,LifeBuoy} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {vahedchiCharacterReview} from '../brand/vahedchi-preview';
import {scrollPreviewSection} from '../brand/preview-section-navigation';
import {publicDemoEnabled} from '../config/demo-availability';
import {VahedchiLandingPlanner} from '../brand/VahedchiLandingPlanner';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';
import type {PashoCue} from '../brand/pasho-state';

const VachiProductPortrait=React.lazy(()=>import('../brand/VachiProductPortrait'));
const fa=(n:number)=>n.toLocaleString('fa-IR');

const capabilities=[
  {id:'passed',icon:BookOpen,title:'از سوابق شروع کن',description:'درس‌های گذرانده و چارت تحصیلی‌ات را یک‌جا مرور کن.'},
  {id:'recommendations',icon:LayoutGrid,title:'با آگاهی انتخاب کن',description:'پیشنهاد درس‌ها را با شرایط آموزشی خودت مقایسه کن.'},
  {id:'registration',icon:ClipboardList,title:'استاد و اولویت را مشخص کن',description:'گروه اول، جایگزین‌ها و صف آمادهٔ ثبت دستی را انتخاب کن.'},
  {id:'schedule',icon:CalendarDays,title:'برنامه هفتگی را مرور کن',description:'ساعت کلاس‌ها، تداخل‌ها و زمان امتحان را کنار هم ببین.'},
] as const;
export function VahedchiProductLanding(){
  const {user,isLoading}=useAuth();
  const entry=landingEntry(publicDemoEnabled,user,isLoading);
  const [sampleCue,setSampleCue]=React.useState<{cue:PashoCue;revision:number}|null>(null);
  const onSampleCue=(cue:PashoCue)=>setSampleCue(previous=>({cue,revision:(previous?.revision??0)+1}));
  return <div lang="fa" dir="rtl" className="vh-home" data-product-design="vahedchi">
    <a href="#vh-main" className="vh-skip-link" onClick={scrollPreviewSection}>رفتن به محتوای اصلی</a>
    <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
    <main id="vh-main" tabIndex={-1}>
      <section id="vh-intro" className="vh-hero" data-character-review={vahedchiCharacterReview?'true':undefined} aria-labelledby="vh-title">
        <div className="vh-hero-copy">
          <p className="vh-eyebrow"><span aria-hidden="true"/> برنامه‌ریزی تحصیلی، یکپارچه</p>
          <h1 id="vh-title">ترم بعدت را <span>هوشمندانه بچین.</span></h1>
          <p className="vh-lead">از مرور چارت و درس‌های گذرانده تا انتخاب استاد و برنامه هفتگی؛ همه در یک فضای منظم، برای تصمیم‌های بهتر.</p>
          <div className="vh-hero-actions"><Link to={entry.start} className="vh-primary">{entry.label} <ArrowLeft size={20} aria-hidden="true"/></Link><a href="#product" className="vh-secondary" onClick={scrollPreviewSection}>آشنایی با واحدچی</a></div>
          <p className="vh-hero-note"><ShieldCheck size={17} aria-hidden="true"/> {publicDemoEnabled?'دموی رایگان با داده نمونه؛ بدون ثبت رسمی دانشگاه.':'نتیجه به اطلاعات و قوانین معتبر دانشگاه وابسته است.'}</p>
          <div className="vh-hero-route"><span>مسیر دانشجو</span><ol><li>سوابق</li><li>درس و استاد</li><li>جدول هفتگی</li></ol></div>
        </div>
        <div className="vh-product-visual" aria-label={publicDemoEnabled?'نمای نمونه برنامه‌ریز دانشجویی':'مراحل کار برنامه‌ریز دانشجویی'}>
          {vahedchiCharacterReview&&<React.Suspense fallback={<div className="vh-vachi-review-placeholder" aria-hidden="true"/>}><VachiProductPortrait cue={sampleCue?.cue} revision={sampleCue?.revision}/></React.Suspense>}
          <VahedchiLandingPlanner demo={publicDemoEnabled} scheduleTarget={entry.student('schedule')} onSampleCue={vahedchiCharacterReview?onSampleCue:undefined}/>
          <p className="vh-visual-caption">{publicDemoEnabled?'نمای نمونه بر اساس داده‌های آزمایشی؛ نه تأیید مجاز بودن انتخاب واحد.':'پیشنهادها پس از ثبت اطلاعات واقعی تحصیلی و بررسی قوانین ارائه می‌شوند.'}</p>
        </div>
      </section>
      <section id="product" className="vh-section" aria-labelledby="vh-product-title">
        <div className="vh-section-intro"><p className="vh-eyebrow">یک مسیر، از ابتدا تا انتها</p><h2 id="vh-product-title">ترم را مرحله‌به‌مرحله آماده کن.</h2><p>به جای جابه‌جایی بین فایل‌ها و جدول‌های پراکنده، اطلاعات ضروری را کنار هم ببین.</p></div>
        <div className="vh-capabilities">{capabilities.map(({id,icon:Icon,title,description},i)=><article key={id}><div className="vh-cap-top"><span className="vh-cap-symbol"><Icon size={28} aria-hidden="true"/></span><span className="vh-step-number">{fa(i+1).padStart(2,'۰')}</span></div><h3>{title}</h3><p>{description}</p><Link to={entry.student(id)} aria-label={'مشاهده بخش: '+title}>مشاهده بخش <ArrowUpLeft size={17} aria-hidden="true"/></Link></article>)}</div>
      </section>
      <section id="education" className="vh-education" aria-labelledby="vh-education-title">
        <div><p className="vh-eyebrow">برای تیم آموزشی</p><h2 id="vh-education-title">تصمیم‌گیری آموزشی،<br/> با اطلاعات منظم.</h2><p>مدیران گروه و تیم آموزش می‌توانند در محدوده دسترسی خود، نیازسنجی، چارت و اطلاعات ارائه درس‌ها را مدیریت کنند.</p><Link to={entry.education} className="vh-secondary">{publicDemoEnabled?'مشاهده محیط مدیریت نمونه':'ورود به سامانه'} <ArrowLeft size={18} aria-hidden="true"/></Link></div>
        <div className="vh-education-list">{[{tab:'demand',icon:ClipboardList,title:'نیازسنجی ترم آینده',desc:'مرور درخواست‌ها و گزارش‌های گروه'},{tab:'curricula',icon:GraduationCap,title:'چارت و قوانین آموزشی',desc:'تعریف و بررسی ساختار آموزشی'},{tab:'offerings',icon:CalendarDays,title:'مدیریت ارائه درس‌ها',desc:'مرور گروه‌های ارائه‌شده و برنامه‌ها'}].map(({tab,icon:Icon,title,desc})=>{
          const target=entry.educationTask(tab as 'demand'|'curricula'|'offerings');
          return target?<Link key={tab} to={target} className="vh-education-task" aria-label={'بخش مدیریت: '+title}><Icon size={24} aria-hidden="true"/><span><strong>{title}</strong><small>{desc}</small></span><ArrowUpLeft size={18} aria-hidden="true"/></Link>:<div key={tab}><Icon size={24} aria-hidden="true"/><span><strong>{title}</strong><small>{desc}</small><small>بسته به سطح دسترسی</small></span></div>;
        })}</div>
      </section>
      <section className="vh-questions" id="vh-questions" aria-labelledby="vh-questions-title">
        <div><p className="vh-eyebrow">قبل از شروع</p><h2 id="vh-questions-title">سؤالی داری؟</h2><p>چند نکته مهم درباره حساب کاربری و برنامه‌ریزی ترم.</p></div>
        <div className="vh-question-list">{[
          ['واحدچی جایگزین سامانه رسمی دانشگاه است؟','خیر. واحدچی برای برنامه‌ریزی و بررسی شرایط آموزشی است. حتی صف آمادهٔ ثبت، ثبت خودکار درس نیست؛ انتخاب واحد رسمی و اعتبار نهایی در سامانه دانشگاه (معیار) تعیین می‌شود.'],
          ['چطور به حساب دانشجویی دسترسی پیدا کنم؟','دانشجویان از صفحه ثبت‌نام حساب خود را ایجاد می‌کنند. اطلاعات تحصیلی را با دقت ثبت کنید تا برنامه متناسب با شرایط شما آماده شود.'],
          ['حساب استاد و مدیر گروه چطور فعال می‌شود؟','حساب کاربران غیردانشجو توسط مدیر ارشد ایجاد و دسترسی‌ها مشخص می‌شود. در اولین ورود باید رمز موقت خود را تغییر دهند.'],
        ].map(([question,answer])=><details key={question}><summary>{question}<ChevronDown size={18} aria-hidden="true"/></summary><p>{answer}</p></details>)}</div>
      </section>
      <section className="vh-close" aria-labelledby="vh-close-title"><div><p className="vh-eyebrow">قدم بعدی</p><h2 id="vh-close-title">برای ترم بعد آماده‌ای؟</h2></div><div className="vh-close-actions"><Link to={entry.start} className="vh-primary">{entry.label} <ArrowLeft size={20} aria-hidden="true"/></Link><Link to="/help" className="vh-secondary"><LifeBuoy size={17} aria-hidden="true"/> راهنما و پشتیبانی</Link></div></section>
    </main>
  </div>;
}
