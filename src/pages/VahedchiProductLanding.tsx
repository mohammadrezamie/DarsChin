import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,BookOpen,CalendarDays,ClipboardList,GraduationCap,LayoutGrid,ShieldCheck,ArrowUpLeft,ChevronDown,LifeBuoy,Check,Clock3,ListOrdered,Layers3} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {vahedchiCharacterReview,vahedchiDraftActor} from '../brand/vahedchi-preview';
import {scrollPreviewSection} from '../brand/preview-section-navigation';
import {publicDemoEnabled} from '../config/demo-availability';
import {VahedchiLandingPlanner} from '../brand/VahedchiLandingPlanner';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';
import {PrerequisiteExample,ConflictExample} from '../brand/PublicProductExamples';
import '../brand/public-product-tours.css';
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
  const showActor=publicDemoEnabled&&(vahedchiDraftActor||vahedchiCharacterReview);
  const [sampleCue,setSampleCue]=React.useState<{cue:PashoCue;revision:number}|null>(null);
  const onSampleCue=(cue:PashoCue)=>setSampleCue(previous=>({cue,revision:(previous?.revision??0)+1}));
  return <div lang="fa" dir="rtl" className="vh-home vh-rebuild" data-product-design="vahedchi" data-visual-rebuild="semester-studio">
    <a href="#vh-main" className="vh-skip-link" onClick={scrollPreviewSection}>رفتن به محتوای اصلی</a>
    <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
    <main id="vh-main" tabIndex={-1}>
      <section id="vh-intro" className="vh-hero" data-character-review={vahedchiCharacterReview?'true':undefined} aria-labelledby="vh-title">
        <div className="vh-hero-copy">
          {vahedchiDraftActor&&<p className="vh-draft-status"><span aria-hidden="true"/> نسخهٔ آزمایشی طراحی جدید</p>}
          <p className="vh-eyebrow"><CalendarDays size={20} aria-hidden="true"/> دستیار انتخاب واحد و برنامه‌ریزی تحصیلی</p>
          <h1 id="vh-title">ترم بعدت را<br/>خودت بساز.</h1>
          <p className="vh-lead">بدون گم‌شدن میان چارت‌ها، لیست استادها و ساعت کلاس‌ها. مسیر انتخاب واحدت را از سوابق تحصیلی تا جدول هفتگی در واحدچی بساز.</p>
          <div className="vh-hero-actions"><Link to={entry.start} className="vh-primary">{entry.label} <ArrowLeft size={20} aria-hidden="true"/></Link><a href="#product" className="vh-secondary" onClick={scrollPreviewSection}>آشنایی با واحدچی</a></div>
          <p className="vh-hero-note"><ShieldCheck size={18} aria-hidden="true"/> {publicDemoEnabled?'محیط نمونه؛ انتخاب‌های آزمایشی ثبت رسمی دانشگاه نیستند.':'اعتبار انتخاب‌ها به اطلاعات و مقررات معتبر دانشگاه وابسته است.'}</p>
          <div className="vh-hero-route"><span>مسیر ترم تو</span><ol>{[{tab:'passed',icon:BookOpen,label:'سوابق تحصیلی'},{tab:'recommendations',icon:LayoutGrid,label:'درس و استاد'},{tab:'schedule',icon:CalendarDays,label:'برنامه هفتگی'}].map(({tab,icon:Icon,label})=><li key={tab}><Link to={entry.student(tab)}><Icon size={20} aria-hidden="true"/>{label}</Link></li>)}</ol></div>
        </div>
        <div className="vh-hero-art" data-hero-character={showActor?'draft':'none'}>
          <div className="vh-stage-grid" aria-hidden="true"/>
          {showActor?<><span className="vh-stage-label">همراه ترم تو <span lang="en" dir="ltr" translate="no">VACHI</span></span>
            <React.Suspense fallback={<div className="vh-vachi-review-placeholder" aria-hidden="true"/>}><VachiProductPortrait cue={sampleCue?.cue} revision={sampleCue?.revision}/></React.Suspense>
            <a href="#try-plan" className="vh-stage-link" onClick={scrollPreviewSection}>با واچی برنامه را امتحان کن <ArrowLeft size={17} aria-hidden="true"/></a></>:
            <div className="vh-term-board"><span className="vh-term-board-title"><CalendarDays size={23} aria-hidden="true"/> دفتر برنامه ترم</span>
             {[{icon:BookOpen,title:'سوابق و چارت',sub:'نقطه شروع مسیر تحصیلی'},{icon:ListOrdered,title:'گروه‌های اولویت‌دار',sub:'انتخاب درس، استاد و جایگزین'},{icon:CalendarDays,title:'جدول هفتگی',sub:'مرور ساعت کلاس و امتحان'}].map(({icon:Icon,title,sub},i)=><div className="vh-term-sheet" key={title}><span className="vh-term-symbol"><Icon size={28} aria-hidden="true"/></span><span><strong>{title}</strong><small>{sub}</small></span><b aria-hidden="true">{fa(i+1)}</b></div>)}
            </div>}
        </div>
      </section>
      <section id="try-plan" className="vh-studio" aria-labelledby="vh-studio-title">
        <div className="vh-studio-story"><p className="vh-eyebrow"><Layers3 size={18} aria-hidden="true"/> {publicDemoEnabled?'برنامه‌ریز تعاملی':'از ایده تا برنامه'}</p><h2 id="vh-studio-title">{publicDemoEnabled?'اول امتحانش کن، بعد انتخاب کن.':'برنامه‌ات را یک‌جا ببین.'}</h2><p>{publicDemoEnabled?'بخش تغییر درس‌های نمونه را باز کن، یک درس اضافه یا کم کن و نتیجه را در همان برنامه ببین. تداخل ساعت کلاس‌ها هم مشخص می‌شود.':'بعد از تکمیل اطلاعات تحصیلی، چارت، پیشنهادها، گروه‌ها و زمان‌های برنامه را در میز کار بررسی کن.'}</p>
          <ul className="vh-studio-points"><li><Check aria-hidden="true" size={18}/> مشاهده واحدها و کلاس‌ها</li><li><Clock3 aria-hidden="true" size={18}/> بررسی تداخل زمانی</li><li><ListOrdered aria-hidden="true" size={18}/> آماده‌سازی اولویت‌های انتخاب</li></ul>
          {showActor&&<div className="vh-studio-message" data-vachi-message><strong>واچی می‌گه:</strong><p aria-live="polite">{sampleCue?.cue.message??'از درس‌های نمونه شروع کن؛ تغییراتت فقط در همین صفحه می‌ماند.'}</p></div>}
          <p className="vh-visual-caption">{publicDemoEnabled?'این یک نمونهٔ زمانی است، نه تأیید شرایط آموزشی یا ثبت‌نام رسمی.':'نتیجه بر اساس اطلاعات و قوانین معتبر ارائه می‌شود.'}</p>
        </div>
        <div className="vh-product-visual" aria-label={publicDemoEnabled?'نمای نمونه برنامه‌ریز دانشجویی':'مراحل کار برنامه‌ریز دانشجویی'}>
          <VahedchiLandingPlanner demo={publicDemoEnabled} scheduleTarget={entry.student('schedule')} onSampleCue={showActor?onSampleCue:undefined}/>
        </div>
      </section>
      <section id="product" className="vh-section" aria-labelledby="vh-product-title">
        <div className="vh-section-intro"><p className="vh-eyebrow">مسیر کامل انتخاب واحد</p><h2 id="vh-product-title">فقط جدول کلاس نیست؛ یک مسیر کامل است.</h2><p>چهار مرحله برای اینکه تصمیم‌های تحصیلی‌ات را با اطلاعات روشن‌تری بگیری.</p></div>
        <div className="vh-capabilities vh-editorial-grid">{capabilities.map(({id,icon:Icon,title,description},i)=><article key={id}><div className="vh-cap-top"><span className="vh-cap-symbol"><Icon size={28} aria-hidden="true"/></span><span className="vh-step-number">{fa(i+1).padStart(2,'۰')}</span></div><h3>{title}</h3><p>{description}</p><Link to={entry.student(id)} aria-label={'مشاهده بخش: '+title}>مشاهده بخش <ArrowUpLeft size={17} aria-hidden="true"/></Link></article>)}</div>
      </section>
      <section className="vh-section vh-feature-proof" aria-labelledby="vh-proof-title"><div className="vh-section-intro"><h2 id="vh-proof-title">قبل از انتخاب، نتیجه را ببین</h2><p>دو مثال تعاملی از شیوهٔ بررسی شرایط و تداخل ساعت کلاس‌ها.</p></div><div className="vh-proof-grid"><div><PrerequisiteExample/><Link className="vh-secondary" to="/features/prerequisites">معرفی پیش‌نیازها <ArrowLeft size={18} aria-hidden="true"/></Link></div><div><ConflictExample/><Link className="vh-secondary" to="/features/schedule">معرفی تداخل‌سنج <ArrowLeft size={18} aria-hidden="true"/></Link></div></div><div className="vh-public-tours-index" aria-label="معرفی ابزارهای بیشتر">{[{path:'/features/academic-record',icon:BookOpen,title:'پرونده تحصیلی'},{path:'/features/recommendations',icon:LayoutGrid,title:'مقایسه استاد و گروه'},{path:'/features/registration',icon:ClipboardList,title:'صف ثبت دستی'}].map(({path,icon:Icon,title})=><Link key={path} to={path}><Icon size={23} aria-hidden="true"/><strong>{title}</strong><ArrowUpLeft size={17} aria-hidden="true"/></Link>)}</div><Link className="vh-primary" to="/features">همه امکانات واحدچی <ArrowLeft size={18} aria-hidden="true"/></Link></section>
      <section id="education" className="vh-education" aria-labelledby="vh-education-title">
        <div><p className="vh-eyebrow">برای تیم آموزشی</p><h2 id="vh-education-title">ترم آینده، از نگاه تیم آموزش.</h2><p>مدیران گروه و تیم آموزش می‌توانند در محدوده دسترسی خود، نیازسنجی، چارت و اطلاعات ارائه درس‌ها را مدیریت کنند.</p><Link to="/for-universities" className="vh-secondary">معرفی ابزارهای آموزش <ArrowLeft size={18} aria-hidden="true"/></Link><Link to={entry.education} className="vh-secondary">{publicDemoEnabled?'مشاهده محیط مدیریت نمونه':'ورود به سامانه'} <ArrowLeft size={18} aria-hidden="true"/></Link></div>
        <div className="vh-education-list">{[{tab:'demand',icon:ClipboardList,title:'نیازسنجی ترم آینده',desc:'مرور درخواست‌ها و گزارش‌های گروه'},{tab:'curricula',icon:GraduationCap,title:'چارت و قوانین آموزشی',desc:'تعریف و بررسی ساختار آموزشی'},{tab:'offerings',icon:CalendarDays,title:'مدیریت ارائه درس‌ها',desc:'مرور گروه‌های ارائه‌شده و برنامه‌ها'}].map(({tab,icon:Icon,title,desc})=>{
          const target=entry.educationTask(tab as 'demand'|'curricula'|'offerings');
          return target?<Link key={tab} to={target} className="vh-education-task" aria-label={'بخش مدیریت: '+title}><Icon size={24} aria-hidden="true"/><span><strong>{title}</strong><small>{desc}</small></span><ArrowUpLeft size={18} aria-hidden="true"/></Link>:<div key={tab}><Icon size={24} aria-hidden="true"/><span><strong>{title}</strong><small>{desc}</small><small>بسته به سطح دسترسی</small></span></div>;
        })}</div>
      </section>
      <section className="vh-home-story"><div><h2>یک راهکار از تکین‌پرو</h2><p>واحدچی برای روشن‌تر کردن مسیر انتخاب واحد ساخته شده است. با داستان شکل‌گیری محصول و شرکت سازنده آشنا شو.</p></div><Link className="vh-secondary" to="/about">درباره ما <ArrowLeft size={18} aria-hidden="true"/></Link></section>
      <section className="vh-questions" id="vh-questions" aria-labelledby="vh-questions-title">
        <div><p className="vh-eyebrow">قبل از شروع</p><h2 id="vh-questions-title">سؤالی داری؟</h2><p>چند نکته مهم درباره حساب کاربری و برنامه‌ریزی ترم.</p></div>
        <div className="vh-question-list">{[
          ['واحدچی جایگزین سامانه رسمی دانشگاه است؟','خیر. واحدچی برای برنامه‌ریزی و بررسی شرایط آموزشی است. حتی صف آمادهٔ ثبت، ثبت خودکار درس نیست؛ انتخاب واحد رسمی و اعتبار نهایی در سامانه دانشگاه (معیار) تعیین می‌شود.'],
          ['چطور به حساب دانشجویی دسترسی پیدا کنم؟','دانشجویان از صفحه ثبت‌نام حساب خود را ایجاد می‌کنند. اطلاعات تحصیلی را با دقت ثبت کنید تا برنامه متناسب با شرایط شما آماده شود.'],
          ['حساب استاد و مدیر گروه چطور فعال می‌شود؟','حساب کاربران غیردانشجو توسط مدیر ارشد ایجاد و دسترسی‌ها مشخص می‌شود. در اولین ورود باید رمز موقت خود را تغییر دهند.'],
        ].map(([question,answer])=><details key={question}><summary>{question}<ChevronDown size={18} aria-hidden="true"/></summary><p>{answer}</p></details>)}</div>
      </section>
      <section className="vh-close" aria-labelledby="vh-close-title"><div><p className="vh-eyebrow">ترم خودت را بساز</p><h2 id="vh-close-title">آماده‌ای برنامه‌ات را بچینی؟</h2><p>از پرونده تحصیلی شروع کن؛ هر مرحله روشن و قابل بازبینی است.</p></div><div className="vh-close-actions"><Link to={entry.start} className="vh-primary">{entry.label} <ArrowLeft size={20} aria-hidden="true"/></Link><Link to="/help" className="vh-secondary"><LifeBuoy size={17} aria-hidden="true"/> راهنما و پشتیبانی</Link></div></section>
    </main>
  </div>;
}
