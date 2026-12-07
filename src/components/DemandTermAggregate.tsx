import React,{useEffect,useRef,useState} from 'react';
import type {DemandSurvey} from '../types';
import {apiRequest} from '../utils/api';
import {buildTermAggregateWorkbook,demandWorkbookMime} from '../domain/demand-workbook';
import {aggregateCandidates,DEMAND_AGGREGATE_MAX,validAggregateReport,type DemandAggregate} from '../domain/demand-aggregate';

export function DemandTermAggregate({survey,surveys,chosen,updateChosen,courseName,yearLabel}:{
 survey:DemandSurvey;surveys:readonly DemandSurvey[];chosen:readonly string[];updateChosen:(update:(old:string[])=>string[])=>void;courseName:(id:string)=>string;yearLabel:(id:string)=>string}){
 const candidates=aggregateCandidates(survey,surveys);
 const [stored,setResult]=useState<{key:string;data:DemandAggregate}>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const request=useRef<AbortController|null>(null);
 const activeIds=chosen.filter(id=>candidates.some(s=>s.id===id));
 const key=JSON.stringify([survey.id,survey.updatedAt,survey.status,activeIds,candidates.map(s=>[s.id,s.updatedAt,s.status])]);
 const result=stored?.key===key?stored.data:undefined;
 useEffect(()=>{request.current?.abort();setResult(undefined);setError('');setBusy(false);return()=>request.current?.abort();},[key]);
 const load=async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  const ids=[survey.id,...activeIds];setBusy(true);setError('');setResult(undefined);
  try{
   const r=await apiRequest<unknown>('/api/demand/surveys/'+encodeURIComponent(survey.id)+'/aggregate',{method:'POST',body:JSON.stringify({surveyIds:ids}),signal:controller.signal});
   if(controller.signal.aborted)return;
   if(!r.success){setError(r.error||'گزارش تجمیعی دریافت نشد.');return;}
   const courses=[...survey.courseIds,...candidates.filter(candidate=>activeIds.includes(candidate.id)).flatMap(candidate=>candidate.courseIds)];
   if(!validAggregateReport(r.data,ids,courses)){setError('گزارش تجمیعی کامل یا معتبر نیست؛ دوباره محاسبه کنید.');return;}
   setResult({key,data:r.data});
  }catch{if(!controller.signal.aborted)setError('گزارش تجمیعی دریافت نشد.');}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 const exportWorkbook=()=>{
  if(!result)return;
  const labels=new Map([survey,...candidates].map(s=>[s.id,s.title]));
  const bytes=buildTermAggregateWorkbook(result,survey.targetTermId,id=>labels.get(id)||id,courseName,yearLabel,new Date().toISOString());
  const url=URL.createObjectURL(new Blob([bytes],{type:demandWorkbookMime}));
  try{const a=document.createElement('a');a.href=url;a.download='darschin-term-demand.xlsx';document.body.appendChild(a);a.click();a.remove();}
  finally{window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
 };
 if(survey.status==='DRAFT')return null;
 const n=(v:number)=>v.toLocaleString('fa-IR');
 return <section aria-label="گزارش تجمیعی نیازسنجی‌های هم‌نیمسال" className="min-w-0 space-y-3 rounded-2xl border border-slate-300 p-3 dark:border-slate-700 sm:p-4">
  <h4 className="font-bold">گزارش تجمیعی ورودی‌ها</h4>
  <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">فرم‌های همین نیمسال، رشته، مقطع و واحد را انتخاب کنید. هر حساب فقط یک‌بار شمرده می‌شود؛ درس‌های درخواستی از آخرین پاسخ هر فرم به‌صورت اجتماع محاسبه می‌شوند. این آمار تعداد ثبت‌نام یا دانشجویان واجد شرایط نیست.</p>
  {!candidates.length?<p className="text-sm">فرم منتشرشدهٔ هم‌نیمسال دیگری وجود ندارد.</p>:<>
   <fieldset className="max-h-60 space-y-2 overflow-y-auto rounded-xl border p-3"><legend className="px-1 text-xs font-bold">فرم‌های گزارش (حداکثر ۲۰ فرم)</legend>
    <p className="break-words text-sm font-bold">{survey.title} · فرم جاری</p>
    {candidates.map(s=><label key={s.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={activeIds.includes(s.id)} disabled={!activeIds.includes(s.id)&&activeIds.length>=DEMAND_AGGREGATE_MAX-1} onChange={e=>{request.current?.abort();setResult(undefined);const checked=e.currentTarget.checked;updateChosen(old=>checked?[...old,s.id]:old.filter(id=>id!==s.id));}}/><span className="min-w-0 break-words">{s.title} · {s.entryYearIds.map(yearLabel).join('، ')}</span></label>)}
   </fieldset>
   <button type="button" className="dc-primary-action min-h-11 rounded-xl border px-4 text-sm font-bold disabled:opacity-50" disabled={!activeIds.length||busy} onClick={()=>void load()}>{busy?'در حال دریافت…':'محاسبه گزارش تجمیعی'}</button>
   {error&&<p role="alert">{error}</p>}
   {result&&<div className="space-y-3" aria-live="polite" data-testid="demand-term-aggregate-result">
    <button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold" onClick={exportWorkbook}>دریافت اکسل گزارش تجمیعی</button>
    <div className="grid gap-2 sm:grid-cols-3">{[['دانشجوی یکتا',result.participantCount],['پاسخ فرم‌ها',result.submittedResponseCount],['بدون درس درخواستی',result.withoutRequests]].map(([label,count])=><div key={label} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><p className="text-xs">{label}</p><strong className="text-xl">{n(Number(count))}</strong></div>)}</div>
    <p className="text-xs">تفکیک ورودی بر اساس اطلاعات زمان پاسخ است. اختلاف ورودی در سوابق به‌صورت مستقل نشان داده می‌شود.</p>
    {result.cohorts.map(g=><details key={g.entryYearId??'ambiguous'} className="rounded-xl border p-3"><summary className="cursor-pointer font-bold">{g.entryYearId?yearLabel(g.entryYearId):'ورودی نامشخص یا متعارض'} · {n(g.participantCount)} نفر</summary><ul className="mt-2 space-y-1 text-sm">{g.byCourse.map(c=><li key={c.courseId}>{courseName(c.courseId)} · {n(c.count)} نفر</li>)}</ul></details>)}
    <h5 className="font-bold">تقاضای یکتای هر درس</h5><ul className="space-y-1 text-sm">{result.byCourse.map(c=><li key={c.courseId} className="flex justify-between gap-2 rounded-lg border p-2"><span className="min-w-0 break-words">{courseName(c.courseId)}</span><bdi>{n(c.count)}</bdi></li>)}</ul>
   </div>}
  </>}
 </section>;
}
