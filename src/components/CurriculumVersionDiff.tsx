import React,{useEffect,useRef,useState} from 'react';
import type {AcademicRule,Course,Curriculum,CurriculumCourse,Track} from '../types';
import {sameCurriculumScope} from '../domain/student-curriculum';
import {compareChartVersions,readChartVersionSnapshot} from '../domain/curriculum-version-diff';
import {curriculumRuleText} from '../domain/curriculum-review';
import {apiRequest} from '../utils/api';
const fa=(n:number)=>n.toLocaleString('fa-IR');
const classifications={MAJOR_REQUIRED:'رشته‌ای اجباری',MAJOR_ELECTIVE:'رشته‌ای اختیاری',TRACK_REQUIRED:'گرایشی اجباری',TRACK_ELECTIVE:'گرایشی اختیاری'} as const;
const states={active:'فعال',draft:'پیش‌نویس',archived:'آرشیو'} as const;
type Diff=NonNullable<ReturnType<typeof compareChartVersions>>;
export function CurriculumVersionDiff({chart,charts,courses,tracks}:{chart:Curriculum;charts:readonly Curriculum[];courses:readonly Course[];tracks:readonly Track[]}){
 const choices=charts.filter(c=>c.id!==chart.id&&sameCurriculumScope(c,chart));
 const [sourceId,setSourceId]=useState('');
 const source=choices.find(c=>c.id===sourceId);
 const context=JSON.stringify([chart.id,chart.version,chart.status,source?.id,source?.version,source?.status]);
 const [result,setResult]=useState<{context:string;diff:Diff}|null>(null);
 const [pending,setPending]=useState<string|null>(null);
 const [error,setError]=useState<{context:string;message:string}|null>(null);
 const request=useRef(0);
 useEffect(()=>()=>{request.current++;},[]);
 const inspect=async()=>{
  if(!source||pending===context)return;
  const sequence=++request.current;
  setPending(context);setResult(null);setError(null);
  try{
   const [old,next]=await Promise.all([source,chart].map(c=>apiRequest<unknown>('/api/curriculum/'+encodeURIComponent(c.id)+'/full')));
   if(sequence!==request.current)return;
   const before=old.success?readChartVersionSnapshot(old.data,source):null,after=next.success?readChartVersionSnapshot(next.data,chart):null;
   const diff=before&&after?compareChartVersions(before,after):null;
   if(!diff){setError({context,message:'نسخه یا اطلاعات مقایسه کامل و معتبر نیست؛ دوباره فهرست چارت‌ها را بررسی کن.'});return;}
   setResult({context,diff});
  }catch{if(sequence===request.current)setError({context,message:'دریافت اطلاعات دو نسخه ممکن نشد.'});}
  finally{if(sequence===request.current)setPending(null);}
 };
 if(!choices.length)return null;
 const diff=result?.context===context?result.diff:null;
 const name=(id:string)=>courses.find(c=>c.id===id)?.name||id;
 const scope=(id?:string|null)=>id?tracks.find(t=>t.id===id)?.name||id:'مشترک';
 const describe=(a:CurriculumCourse)=>[classifications[a.classification],'نیمسال '+fa(a.suggestedSemester),a.categoryOverride?'دسته‌بندی '+a.categoryOverride:'دسته‌بندی اصلی درس'].join(' · ');
 const ruleText=(r:AcademicRule)=>name(r.targetCourseId)+' — '+(r.relationshipType==='PREREQUISITE'?'پیش‌نیاز':'هم‌نیاز')+' '+curriculumRuleText(r.expression,name)+' · '+scope(r.trackId)+(r.majorId?' · رشته '+r.majorId:'')+(r.entryYearId?' · ورودی '+r.entryYearId:'')+(r.notes?' · یادداشت: '+r.notes:'');
 const total=diff?diff.added.length+diff.removed.length+diff.changed.length+diff.rulesAdded.length+diff.rulesRemoved.length:0;
 return <section className="vh-curriculum-review rounded-xl border p-3 space-y-3" aria-label="مقایسه نسخه‌های چارت" data-curriculum-version-diff>
  <h3 className="text-sm font-bold">مقایسه نسخه‌های چارت</h3>
  <p className="text-xs leading-7">نسخه انتخابی در برابر نسخه جاری {chart.version} مقایسه می‌شود. فقط انتساب‌های فعال و روابط پیش‌نیاز و هم‌نیازِ پاسخ فعلی؛ اطلاعات تاریخی بانک درس و شرایط فارغ‌التحصیلی در این مقایسه نیست. نتیجه صرفاً خواندنی است و مجوز انتشار نیست.</p>
  <div className="grid min-w-0 grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><label className="vh-chart-version-field text-xs">نسخه مبنا<select aria-label="نسخه مبنای مقایسه" className="darschin-field min-h-11" value={source?.id??''} onChange={e=>{request.current++;setSourceId(e.target.value);setResult(null);setError(null);setPending(null);}}><option value="">انتخاب نسخه مبنا</option>{choices.map(c=><option key={c.id} value={c.id}>{c.version} — {states[c.status]} — {c.name}</option>)}</select></label><button type="button" className="dc-secondary-action min-h-11 min-w-0 px-3 text-xs whitespace-normal" disabled={!source||pending===context} onClick={()=>void inspect()}>{pending===context?'در حال مقایسه…':'دریافت و مقایسه دو نسخه'}</button></div>
  {source&&<p className="vh-chart-version-choice text-xs leading-7"><span>نسخه مبنا: </span><bdi>{source.version}</bdi> · {source.name}</p>}
  {error?.context===context&&<p role="status" className="text-xs leading-7">{error.message}</p>}
  {diff&&<div data-version-diff-result className="space-y-3">
   <div className="vh-curriculum-review-metrics">{[['انتساب افزوده',diff.added.length],['انتساب حذف‌شده',diff.removed.length],['انتساب تغییرکرده',diff.changed.length],['تغییر روابط',diff.rulesAdded.length+diff.rulesRemoved.length]].map(([label,n])=><div key={label}><span>{label}</span><strong>{fa(Number(n))}</strong></div>)}</div>
   <p role="status" className="text-xs">انتساب‌های فعال: {fa(diff.beforeCount)} ← {fa(diff.afterCount)} · {total?fa(total)+' تفاوت ساختاری':'تفاوت ساختاری در داده‌های بررسی‌شده پیدا نشد'}</p>
   {([['افزوده‌شده',diff.added],['حذف‌شده',diff.removed]] as const).map(([label,rows])=>rows.length>0&&<details key={label}><summary className="min-h-11 cursor-pointer text-sm font-bold">{label} ({fa(rows.length)})</summary><ul className="list-disc ps-5 text-xs leading-7">{rows.map(a=><li key={a.id}>{name(a.courseId)} · {scope(a.trackId)} · {describe(a)}</li>)}</ul></details>)}
   {diff.changed.length>0&&<details><summary className="min-h-11 cursor-pointer text-sm font-bold">تغییر نیمسال یا نوع درس ({fa(diff.changed.length)})</summary><ul className="list-disc ps-5 text-xs leading-7">{diff.changed.map(row=><li key={row.after.id}><strong>{name(row.after.courseId)} · {scope(row.after.trackId)}</strong><p>قبل: {describe(row.before)}</p><p>بعد: {describe(row.after)}</p></li>)}</ul></details>}
   {([['روابط افزوده',diff.rulesAdded],['روابط حذف‌شده',diff.rulesRemoved]] as const).map(([label,rows])=>rows.length>0&&<details key={label}><summary className="min-h-11 cursor-pointer text-sm font-bold">{label} ({fa(rows.length)})</summary><ul className="list-disc ps-5 text-xs leading-7">{rows.map((r,i)=><li key={i}>{ruleText(r)}</li>)}</ul></details>)}
  </div>}
 </section>;
}
