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
  { icon:CalendarDays, label:'برنامه هفتگی', href:'#schedule', tone:'aqua' },
  { icon:Sparkles, label:'پیشنهاد درس', href:'#recommendations', tone:'orange' },
  { icon:Layers, label:'مدیریت کلاس‌ها', href:'#workspaces', tone:'navy' },
] as const;
const scenes:Record<'welcome'|'thinking'|'guide', {label:string;message:string}>={
  welcome:{label:'سلام',message:'سلام! من '+companionName.fa+' هستم. بیا این ترم رو با هم بچینیم!'},
  thinking:{label:'مطالعه',message:'درس‌ها و شرایطشون رو با هم بررسی کنیم.'},
  guide:{label:'راهنمایی',message:'برنامه هفتگی و پیشنهاد درس همین‌جاست.'},
};
export function VahedchiWelcome(){
  const [pose,setPose]=useState<keyof typeof scenes>('welcome');
  const [paused,setPaused]=useState(false);
  const [hidden,setHidden]=useState(false);
  const mood:PashoMood=pose;
  return <section className="vc-welcome" aria-labelledby="vc-heading" dir="rtl">
    <div className="vc-orbit-art" aria-hidden="true"/>
    <div className="vc-hero-grid">
      <div className="vc-copy">
        <p className="vc-kicker"><span/> همراه هوشمند دانشجو</p>
        <VahedchiLockup className="vc-hero-lockup"/>
        <h1 id="vc-heading">انتخاب واحد،<br/><em>هوشمندتر و ساده‌تر.</em></h1>
        <p className="vc-lead">از انتخاب درس تا ساخت برنامه هفتگی، واحدچی کنارته.</p>
        <div className="vc-cta-row">
          <Link className="vc-primary" to={publicDemoEnabled?'/demo/student':'/register'}>شروع با واحدچی <ArrowLeft aria-hidden="true" size={20}/></Link>
          <a className="vc-secondary" href="#hero" onClick={scrollPreviewSection}>امتحان برنامه‌ریز</a>
        </div>
        <p className="vc-trust"><ShieldCheck aria-hidden="true" size={16}/> دادهٔ نمونه · بدون ثبت رسمی دانشگاه</p>
        <div className="vc-features">{actions.map(({icon:Icon,label,href,tone})=><a key={href} href={href} onClick={scrollPreviewSection} className="vc-glass vc-feature" data-tone={tone}><span><Icon size={27} aria-hidden="true"/></span><strong>{label}</strong></a>)}</div>
        <VahedchiQuickPlan/>
      </div>
      <div className="vc-character" data-paused={paused}>
        <div className="vc-scene-title"><span><GraduationCap size={17} aria-hidden="true"/> {companionName.fa} · رفیق دانشجویی تو</span><button type="button" className="vc-small" onClick={()=>setHidden(v=>!v)} aria-pressed={hidden}>{hidden?'نمایش شخصیت':'پنهان کردن شخصیت'}</button></div>
        {!hidden&&<>
          <div className="vc-platform" aria-hidden="true"/>
          <div className="vc-character-model">
            <Pasho3D interactive mood={mood} paused={paused} visit={0} cueKey={pose} fallback={<div className="vc-no-render"><VahedchiMark/><p>نمای سه‌بعدی در دسترس نیست.</p></div>}/>
          </div>
          <p className="vc-orbit-hint">برای چرخاندن واچی، روی مدل بکش یا از دکمه‌ها استفاده کن.</p>
          <p className="vc-speech vc-glass" role="status">{scenes[pose].message}</p>
          <div className="vc-character-actions" aria-label="کنترل شخصیت سه‌بعدی">
            {(Object.keys(scenes) as (keyof typeof scenes)[]).map(key=><button type="button" key={key} aria-pressed={pose===key} onClick={()=>setPose(key)}>{scenes[key].label}</button>)}
            <button type="button" aria-pressed={paused} onClick={()=>setPaused(v=>!v)}>{paused?'ادامه حرکت':'توقف حرکت'}</button>
          </div>
        </>}
      </div>
    </div>
  </section>;
}
