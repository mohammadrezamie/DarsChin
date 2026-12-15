import React,{useState} from 'react';
import {reviewCurriculumScope} from '../domain/curriculum-review';
import type {AcademicRule,Course,Curriculum,CurriculumCourse,Track} from '../types';
const labels={catalog:'اطلاعات درس ناقص یا تکراری',assignment:'انتساب تکراری یا ناسازگار',semester:'نیمسال پیشنهادی نامعتبر یا مبهم','late-prerequisite':'پیش‌نیاز در نیمسال قبل از درس هدف قرار ندارد','unknown-prerequisite':'ترتیب پیش‌نیاز قابل بررسی نیست'} as const;
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function CurriculumReviewPanel({chart,assignments,courses,rules,tracks}:{chart:Curriculum;assignments:readonly CurriculumCourse[];courses:readonly Course[];rules:readonly AcademicRule[];tracks:readonly Track[]}){
 const [track,setTrack]=useState('');
 const selected=tracks.some(t=>t.id===track)?track:null;
 const result=reviewCurriculumScope(chart.id,assignments,courses,rules,selected);
 return <details className="vh-curriculum-review rounded-xl border p-3" data-curriculum-review>
 <summary className="min-h-11 cursor-pointer font-bold text-sm">بازبینی ساختار و نیمسال‌های چارت</summary>
 <p className="text-xs leading-7">بررسی خواندنی نسخه {chart.version}؛ هشدار نیمسال، الزام جدید آموزشی یا مجوز انتشار نیست. دروس اختیاریِ فهرست الزاماً همگی لازم نیستند.</p>
 <label className="block my-3 text-xs">دامنه بازبینی<select aria-label="دامنه بازبینی چارت" className="darschin-field min-h-11" value={selected??''} onChange={e=>setTrack(e.target.value)}><option value="">فقط مشترک</option>{tracks.map(t=><option key={t.id} value={t.id}>{t.name} و مشترک</option>)}</select></label>
 <div className="vh-curriculum-review-metrics">{[['درس یکتا',result.courseCount],['رابطه آموزشی',result.ruleCount],['موارد بررسی',result.issues.length],['خطای ساختاری',result.structuralErrors.length]].map(([label,n])=><div key={label}><span>{label}</span><strong>{fa(Number(n))}</strong></div>)}</div>
 <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 mt-3">{result.loads.map(load=><div key={load.semester} className="vh-curriculum-semester" data-review-semester={load.semester}><strong>نیمسال {fa(load.semester)}</strong><span>{fa(load.courses)} درس · {load.units===null?'واحد نامشخص':fa(load.units)+' واحد در فهرست'}</span></div>)}</div>
 {result.structuralErrors.length>0&&<ul className="list-disc ps-5 text-xs leading-7 mt-3">{result.structuralErrors.map(error=><li key={error}>{error}</li>)}</ul>}
 {result.issues.length>0?<ul className="list-disc ps-5 text-xs leading-7 mt-3">{result.issues.map((issue,i)=><li key={i} data-review-issue={issue.kind}>{courses.find(c=>c.id===issue.courseId)?.name||issue.courseId} — {labels[issue.kind]}</li>)}</ul>:<p className="text-xs mt-3">در بررسی محلی این دامنه، هشدار نیمسال یا انتساب پیدا نشد؛ اعتبار نهایی با سرور است.</p>}
 </details>;
}
