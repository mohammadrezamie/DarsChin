import React from 'react';
import {ArrowDownToLine,UserRound,Layers3,AlertTriangle,GraduationCap} from 'lucide-react';
import type {AcademicLimitInfo} from '../types';
import {displayCockpitCount} from './workspace-cockpit-model';
import {vahedchiDraftActor} from './vahedchi-preview';
const StudentVachi=React.lazy(()=>import('./VachiProductPortrait'));

interface Props {
  name:string; demo:boolean; ready:boolean; selected:number; conflicts:number;
  limits:AcademicLimitInfo|null; onProfile:()=>void; onImport:()=>void; compact?:boolean;showCompanion?:boolean;
}

export function VahedchiProductStudentHeader({name,demo,ready,selected,conflicts,limits,onProfile,onImport,compact=false,showCompanion=false}:Props){
  const metrics=<div className="vh-student-metrics">
    <div><span><Layers3 size={16} aria-hidden="true"/> گروه‌های منتخب</span><strong>{displayCockpitCount(ready?selected:null)}</strong></div>
    <div><span><AlertTriangle size={16} aria-hidden="true"/> تداخل‌های شناسایی‌شده</span><strong>{displayCockpitCount(ready?conflicts:null)}</strong></div>
    <div><span><GraduationCap size={16} aria-hidden="true"/> سقف واحد گزارش‌شده</span><strong>{displayCockpitCount(ready?limits?.effectiveMaxUnits:null)}</strong></div>
  </div>;
  const academicDetails=limits&&<div className="vh-student-academic-details">
    <p>رشته‌ای اجباری: {limits.majorRequiredPassed} گذرانده · {limits.majorRequiredRemaining} باقی‌مانده</p>
    <p>گرایشی اجباری: {limits.trackRequiredPassed} گذرانده · {limits.trackRequiredRemaining} باقی‌مانده</p>
    <p>اختیاری گذرانده: {limits.electivesPassed}</p>
  </div>;
  return <header className={'vh-student-header'+(compact?' vh-student-header-compact':'')} data-product-workspace="student" data-header-density={compact?'compact':'full'} id="vc-student-cockpit" tabIndex={-1}>
    <div className="vh-student-top"><div className="vh-student-greeting"><p className="vh-eyebrow">میز کار دانشجو</p><h1>سلام، {name}</h1>{!compact&&<p>برنامه ترمت را در یک مسیر منظم مدیریت کن.</p>}</div>
      <div className="vh-student-actions"><button type="button" className="vh-secondary" onClick={onProfile}><UserRound size={17} aria-hidden="true"/> پروندهٔ تحصیلی</button><button type="button" className="vh-primary" onClick={onImport}><ArrowDownToLine size={17} aria-hidden="true"/> دریافت دروس</button></div>
    </div>
    {compact?<details className="vh-student-details" data-student-summary><summary>خلاصهٔ برنامه و پیشرفت تحصیلی</summary>{metrics}{academicDetails}</details>:<>
      {metrics}
      {limits&&<details className="vh-student-details"><summary>جزئیات پیشرفت تحصیلی</summary>{academicDetails}</details>}
    </>}
    {demo&&vahedchiDraftActor&&showCompanion&&<aside className="vh-student-companion" aria-label="راهنمای واچی در نسخه آزمایشی"><div><h2>واچی، همراه ترمت</h2><p>{!ready?'اول پرونده و سوابق تحصیلی را بررسی کن.':conflicts>0?'تداخل‌های گزارش‌شده را در جدول هفتگی بررسی کن.':'مرحلهٔ بعد را از مسیر انتخاب واحد ادامه بده.'}</p></div><React.Suspense fallback={<div className="vh-vachi-review-placeholder" aria-hidden="true"/>}><StudentVachi cue={{mood:!ready?'guide':conflicts>0?'review':'thinking',message:''}} revision={selected+conflicts}/></React.Suspense></aside>}
    {demo&&<p className="vh-student-note">چارت‌ها و اطلاعات نمونه، مصوبه یا مجوز رسمی دانشگاه نیستند.</p>}
  </header>;
}
