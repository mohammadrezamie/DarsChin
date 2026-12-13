import {studentPointerHandlers} from '../../brand/student-pointer-motion';
import {heroWeekDayCue} from '../../demo/vahedchi-week-inspector';
import type {DemoDay} from '../../demo/course-planner';
import {quickPlanInitial} from '../../demo/vahedchi-plan-studio';
import {VahedchiHeroWeek} from './VahedchiHeroWeek';
import { vachiPlanReactions } from '../../brand/vachi-plan-reaction';
import { VahedchiJourneyMap } from './VahedchiJourneyMap';
import type { DemoPlanReaction } from '../../demo/vahedchi-plan-studio';
import { VahedchiQuickPlan } from './VahedchiQuickPlan';
import { scrollPreviewSection } from '../../brand/preview-section-navigation';
import { companionName } from '../../brand/companion-name';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarDays, GraduationCap, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { publicDemoEnabled } from '../../config/demo-availability';
import { VahedchiLockup, VahedchiMark } from '../../brand/VahedchiMark';
import { Pasho3D } from '../../brand/Pasho3D';
import type { PashoMood } from '../../brand/pasho-state';
import '../../brand/vahedchi-landing.css';

const actions = [
  { icon:BookOpen, label:'برنامه‌ریزی درس‌ها', href:'#eligibility', tone:'teal' },
  { icon:CalendarDays, label:'برنامه هفتگی', href:'#schedule', tone:'orange' },
  { icon:Sparkles, label:'پیشنهاد هوشمند', href:'#recommendations', tone:'teal' },
  { icon:Layers, label:'مدیریت کلاس‌ها', href:'#workspaces', tone:'navy' },
] as const;
const scenes:Record<'welcome'|'thinking'|'guide', {label:string;message:string}>={
  welcome:{label:'سلام',message:'سلام! من '+companionName.fa+' هستم. بیا این ترم رو با هم بچینیم!'},
  thinking:{label:'مطالعه',message:'درس‌ها و شرایطشون رو با هم بررسی کنیم.'},
  guide:{label:'راهنمایی',message:'برنامه هفتگی و پیشنهاد درس همین‌جاست.'},
};
export function VahedchiWelcome(){
  const [heroSelection,setHeroSelection]=useState<string[]>([...quickPlanInitial]);
  const [reviewDay,setReviewDay]=useState<DemoDay|null>(null);
  const [pose,setPose]=useState<keyof typeof scenes>('welcome');
  const [reaction,setReaction]=useState<DemoPlanReaction|null>(null);
  const [revision,setRevision]=useState(0);
  const [paused,setPaused]=useState(false);
  const [hidden,setHidden]=useState(false);
  const active=reviewDay?heroWeekDayCue(heroSelection,reviewDay):reaction?vachiPlanReactions[reaction]:{mood:pose,message:scenes[pose].message};
  const mood:PashoMood=active.mood;
  const reactToPlan=(next:DemoPlanReaction)=>{setReviewDay(null);setReaction(next);setRevision(n=>n+1);};
  const reviewWeekDay=(day:DemoDay|null)=>{setReviewDay(day);setRevision(n=>n+1);};
  return <section id="vc-intro" className="vc-welcome" aria-labelledby="vc-heading" dir="rtl">
    <div className="vc-orbit-art" aria-hidden="true"/>
    <div className="vc-hero-grid" data-student-motion="ambient" {...studentPointerHandlers}>
      <div className="vc-copy">
        <p className="vc-kicker"><span/> همراه هوشمند دانشجو</p>
        <VahedchiLockup className="vc-hero-lockup"/>
        <h1 id="vc-heading">انتخاب واحد،<br/><em>هوشمندتر و ساده‌تر</em></h1>
        <p className="vc-lead">چارت، سوابق، پیشنهاد درس و برنامه هفتگی؛ همه در یک مسیر روشن.</p>
        <div className="vc-cta-row">
          <Link className="vc-primary" to={publicDemoEnabled?'/demo/student':'/register'}>شروع با واحدچی <ArrowLeft aria-hidden="true" size={20}/></Link>
          <a className="vc-secondary" href="#vc-studio" onClick={scrollPreviewSection}>آزمایشگاه ترم</a>
          <a className="vc-secondary vc-explore-link" href="#hero" onClick={scrollPreviewSection}>امکانات بیشتر</a>
        </div>
        <p className="vc-trust"><ShieldCheck aria-hidden="true" size={16}/> دادهٔ نمونه · بدون ثبت رسمی دانشگاه</p>
      </div>
      <div className="vc-character" data-paused={paused} data-hidden={hidden}>
        <div className="vc-scene-title"><span><GraduationCap size={17} aria-hidden="true"/> {companionName.fa} · رفیق دانشجویی تو</span><button type="button" className="vc-small" onClick={()=>setHidden(v=>!v)} aria-pressed={hidden}>{hidden?'نمایش شخصیت':'پنهان کردن شخصیت'}</button></div>
        {!hidden&&<>
          <div className="vc-character-model">
            <div className="vc-scene-light" aria-hidden="true"/>
            <Pasho3D interactive mood={mood} paused={paused} cueKey={reviewDay??reaction??pose} visit={revision} fallback={<div className="vc-no-render"><VahedchiMark/><p>نمای سه‌بعدی در دسترس نیست.</p></div>}/>
          </div>
          <p className="vc-speech vc-glass" role={reaction&&!reviewDay?undefined:"status"}>{active.message}</p>
          <p className="vc-orbit-hint">مدل را بچرخان یا یکی از سه نمای دوربین را انتخاب کن.</p>
          <div className="vc-character-actions" aria-label="کنترل شخصیت سه‌بعدی">
            {(Object.keys(scenes) as (keyof typeof scenes)[]).map(key=><button type="button" key={key} aria-pressed={!reaction&&!reviewDay&&pose===key} onClick={()=>{setReviewDay(null);setReaction(null);setPose(key);setRevision(n=>n+1);}}>{scenes[key].label}</button>)}
            <button type="button" aria-pressed={paused} onClick={()=>setPaused(v=>!v)}>{paused?'ادامه حرکت':'توقف حرکت'}</button>
          </div>
        </>}
      </div>
      <VahedchiHeroWeek selected={heroSelection} reviewDay={reviewDay} onReviewDay={reviewWeekDay}/>
      <nav className="vc-feature-rail" aria-label="مسیرهای اصلی واحدچی">
        <p>با واحدچی چه کارهایی می‌تونی انجام بدی؟</p>
        <div className="vc-features">{actions.map(({icon:Icon,label,href,tone})=><a key={href} href={href} onClick={scrollPreviewSection} className="vc-glass vc-feature" data-tone={tone} {...(href==="#workspaces"?{}:studentPointerHandlers)} data-student-motion={href==="#workspaces"?undefined:"card"}><span><Icon size={27} aria-hidden="true"/></span><strong>{label}</strong><ArrowLeft className="vc-feature-arrow" size={16} aria-hidden="true"/></a>)}</div>
      </nav>
    </div>
    <VahedchiQuickPlan onReaction={reactToPlan} onSelectionChange={setHeroSelection}/>
    <VahedchiJourneyMap/>
  </section>;
}
