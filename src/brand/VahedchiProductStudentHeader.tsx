import React from 'react';
import {ArrowDownToLine,UserRound} from 'lucide-react';
import type {AcademicLimitInfo} from '../types';
import {displayCockpitCount} from './workspace-cockpit-model';

interface Props {
  name:string; demo:boolean; ready:boolean; selected:number; conflicts:number;
  limits:AcademicLimitInfo|null; onProfile:()=>void; onImport:()=>void; compact?:boolean;
}

export function VahedchiProductStudentHeader({name,demo,ready,selected,conflicts,limits,onProfile,onImport,compact=false}:Props){
  const metrics=<div className="vh-student-metrics">
    <div><span>گروه‌های منتخب</span><strong>{displayCockpitCount(ready?selected:null)}</strong></div>
    <div><span>تداخل‌های شناسایی‌شده</span><strong>{displayCockpitCount(ready?conflicts:null)}</strong></div>
    <div><span>سقف واحد گزارش‌شده</span><strong>{displayCockpitCount(ready?limits?.effectiveMaxUnits:null)}</strong></div>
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
    {demo&&<p className="vh-student-note">چارت‌ها و اطلاعات نمونه، مصوبه یا مجوز رسمی دانشگاه نیستند.</p>}
  </header>;
}
