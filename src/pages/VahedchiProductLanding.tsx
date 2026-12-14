import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,CalendarDays,GraduationCap,ShieldCheck} from 'lucide-react';
import {VahedchiLandingHeader} from '../brand/VahedchiLandingHeader';
import {vahedchiCharacterReview,vahedchiDraftActor} from '../brand/vahedchi-preview';
import {scrollPreviewSection} from '../brand/preview-section-navigation';
import {publicDemoEnabled} from '../config/demo-availability';
import {VahedchiLandingPlanner} from '../brand/VahedchiLandingPlanner';
import {landingEntry} from '../brand/landing-entry';
import {useAuth} from '../context/AuthContext';
import {PrerequisiteExample} from '../brand/PublicProductExamples';
import type {PashoCue} from '../brand/pasho-state';
const VachiProductPortrait=React.lazy(()=>import('../brand/VachiProductPortrait'));
export function VahedchiProductLanding(){
 const {user,isLoading}=useAuth(),entry=landingEntry(publicDemoEnabled,user,isLoading);
 const showActor=publicDemoEnabled&&(vahedchiDraftActor||vahedchiCharacterReview);
 const [sampleCue,setSampleCue]=React.useState<{cue:PashoCue;revision:number}|null>(null);
 return <div lang="fa" dir="rtl" className="vh-home vh-rebuild vh-clean-home" data-product-design="vahedchi" data-visual-rebuild="semester-studio">
  <a href="#vh-main" className="vh-skip-link" onClick={scrollPreviewSection}>رفتن به محتوای اصلی</a>
  <VahedchiLandingHeader account={entry.account} accountLabel={entry.accountLabel}/>
  <main id="vh-main" tabIndex={-1}>
   <section id="vh-intro" className="vh-hero" data-character-review={vahedchiCharacterReview?'true':undefined} aria-labelledby="vh-title">
    <div className="vh-hero-copy">{vahedchiDraftActor&&<p className="vh-draft-status">نسخهٔ آزمایشی</p>}<h1 id="vh-title">ترم بعدت را<br/>خودت بساز.</h1><p className="vh-lead">پیش‌نیازها را بررسی کن، گروه و استاد مناسب را پیدا کن و تداخل کلاس‌ها را پیش از انتخاب واحد بشناس.</p>
    <div className="vh-hero-actions"><Link to={entry.start} className="vh-primary">{entry.label}<ArrowLeft size={20} aria-hidden="true"/></Link><Link to="/features" className="vh-secondary">امکانات واحدچی</Link></div>
    <p className="vh-hero-note"><ShieldCheck size={18} aria-hidden="true"/> برنامه‌ریزی در واحدچی؛ ثبت نهایی در سامانه رسمی دانشگاه.</p></div>
    <div className="vh-hero-art" data-hero-character={showActor?'draft':'none'} data-public-stage><div className="vh-stage-grid" aria-hidden="true"/>
    {showActor?<React.Suspense fallback={<div className="vh-vachi-review-placeholder" aria-hidden="true"/>}><VachiProductPortrait cue={sampleCue?.cue} revision={sampleCue?.revision} showCue={false}/></React.Suspense>:<div className="vh-term-board"><CalendarDays size={68} aria-hidden="true"/><strong>برنامهٔ ترم، در یک نگاه</strong></div>}</div>
   </section>
   <section id="product" className="vh-clean-feature" aria-labelledby="vh-product-title"><div><h2 id="vh-product-title">پیش‌نیازها، روشن و قابل بررسی</h2><p>ببین هر درس به چه درس‌هایی وابسته است و چرا شرایط انتخاب آن برقرار است یا به بررسی نیاز دارد.</p></div><PrerequisiteExample/></section>
   <section id="try-plan" className="vh-studio" aria-labelledby="vh-studio-title"><div className="vh-studio-story"><h2 id="vh-studio-title">برنامهٔ هفتگی‌ات را بساز</h2><p>{publicDemoEnabled?'درس‌های نمونه را تغییر بده و نتیجه را در برنامهٔ هفتگی ببین.':'گروه‌های ارائه‌شده را بررسی کن و برنامهٔ ترمت را بساز.'}</p>{showActor&&<div className="vh-studio-message" data-vachi-message><strong>واچی</strong><p aria-live="polite">{sampleCue?.cue.message??'از یک درس نمونه شروع کن.'}</p></div>}</div><div className="vh-product-visual"><VahedchiLandingPlanner demo={publicDemoEnabled} scheduleTarget={entry.student('schedule')} showWeekGrid onSampleCue={showActor?cue=>setSampleCue(previous=>({cue,revision:(previous?.revision??0)+1})):undefined}/></div></section>
   <section id="education" className="vh-clean-education"><GraduationCap size={34} aria-hidden="true"/><div><h2>برای دانشگاه‌ها</h2><p>مدیریت چارت، نیازسنجی و برنامهٔ ارائهٔ دروس در یک محیط تخصصی.</p></div><Link to="/for-universities" className="vh-secondary">امکانات دانشگاه‌ها <ArrowLeft size={18} aria-hidden="true"/></Link></section>
  </main>
 </div>;
}
