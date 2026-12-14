import React from 'react';
import {GraduationCap} from 'lucide-react';
import type {StudentChartProgress as Progress} from '../types';
const labels={MAJOR_REQUIRED:'رشته‌ای اجباری',TRACK_REQUIRED:'گرایشی اجباری',MAJOR_ELECTIVE:'رشته‌ای اختیاری',TRACK_ELECTIVE:'گرایشی اختیاری'} as const;
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function StudentChartProgress({progress,ready,compact=false}:{progress:Progress|null|undefined;ready:boolean;compact?:boolean}){
 if(!ready||!progress)return <p className="vh-chart-progress-note" role="status">پیشرفت چارت پس از دریافت چارت و سوابق معتبر مشخص می‌شود.</p>;
 const percent=progress.units>0?Math.round(progress.passedUnits/progress.units*100):null;
 return <section className={'vh-chart-progress'+(compact?' vh-chart-progress-compact':'')} aria-label="پیشرفت در چارت تحصیلی" data-chart-progress dir="rtl">
  <header><GraduationCap size={22} aria-hidden="true"/><div><h3>پیشرفت در چارت تحصیلی</h3><p>{progress.curriculumName} · نسخه <bdi>{progress.curriculumVersion}</bdi></p></div></header>
  {progress.scope==='common-only'&&<p className="vh-chart-progress-note">گرایش هنوز تعیین نشده؛ فقط درس‌های مشترک چارت محاسبه شده‌اند.</p>}
  <div className="vh-chart-progress-totals"><div><strong>{fa(progress.passedUnits)} / {fa(progress.units)}</strong><span>واحد از فهرست چارت</span></div><div><strong>{fa(progress.passedCount)} / {fa(progress.courseCount)}</strong><span>درس پاس‌شده در چارت</span></div></div>
  {percent!==null&&<div className="vh-chart-progress-bar"><progress max={progress.units} value={progress.passedUnits} aria-label="سهم واحدهای پاس‌شده از فهرست چارت"/><span>{fa(percent)}٪</span></div>}
  <div className="vh-chart-progress-categories">{progress.rows.filter(r=>r.courseCount>0).map(r=><div key={r.classification} data-chart-category={r.classification}><strong>{labels[r.classification]}</strong><span>{fa(r.passedUnits)} از {fa(r.units)} واحد فهرست · {fa(r.courseCount-r.passedCount)} درس پاس‌نشده</span>{r.units>0&&<progress max={r.units} value={r.passedUnits} aria-label={labels[r.classification]}/>}</div>)}</div>
  <p className="vh-chart-progress-note">این نمای پوشش فهرست چارت است، نه درصد قطعی فارغ‌التحصیلی. همهٔ درس‌های اختیاریِ فهرست الزاماً لازم نیستند؛ سهمیه اختیاری، معادل‌سازی و مجوز ترم آخر جدا بررسی می‌شوند.</p>
 </section>;
}
