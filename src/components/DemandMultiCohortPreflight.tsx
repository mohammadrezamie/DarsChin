import React,{useEffect,useRef,useState} from 'react';
import {apiRequest} from '../utils/api';
import type {DemandAudienceScope,previewDemandAudience} from '../domain/demand-cohort-charts';
import {MAX_MULTI_COHORTS,type MultiCohortChoice,type MultiCohortPreflight} from '../domain/demand-multi-cohort';

export function DemandMultiCohortPreflight({scope,termId,cohorts}:{scope:DemandAudienceScope;termId:string;cohorts:ReturnType<typeof previewDemandAudience>['cohorts']}){
 const ready=cohorts.filter(c=>c.status==='ready'&&c.chartId);
 const [selected,setSelected]=useState<MultiCohortChoice[]>([]);
 const [result,setResult]=useState<{key:string;data?:MultiCohortPreflight;error?:string}>();
 const [busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null);
 const key=JSON.stringify([scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId,termId,selected]);
 useEffect(()=>{request.current?.abort();setBusy(false);return()=>request.current?.abort();},[key]);
 const visible=result?.key===key?result:undefined;
 const update=(id:string,fn:(c:MultiCohortChoice)=>MultiCohortChoice)=>setSelected(old=>old.map(c=>c.entryYearId===id?fn(c):c));
 const run=async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setResult(undefined);
  try{
   const r=await apiRequest<MultiCohortPreflight>('/api/demand/multi-cohort-preflight',{method:'POST',body:JSON.stringify({universityId:scope.universityId,campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,targetTermId:termId,cohorts:selected}),signal:controller.signal});
   if(!controller.signal.aborted)setResult({key,data:r.data,error:r.success&&r.data?.ok?undefined:r.error||'طرح فرم معتبر نیست.'});
  }catch{if(!controller.signal.aborted)setResult({key,error:'اعتبارسنجی انجام نشد.'});}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 return <section aria-label="اعتبارسنجی طرح چندورودی" className="space-y-3 rounded-xl border p-3">
  <h4 className="font-bold">آماده‌سازی طرح نیازسنجی چندورودی</h4>
  <p className="text-sm leading-6">برای هر ورودی درس‌های همان چارت و حدنصاب مستقل را مشخص کنید. این مرحله فقط اعتبارسنجی است؛ هنوز فرم ذخیره یا منتشر نمی‌شود. دامنهٔ این ابزار نیازسنجی عمومی است.</p>
  {ready.length<2?<p className="text-sm">حداقل دو چارت فعال با درس قابل انتخاب لازم است.</p>:ready.map(row=>{
   const choice=selected.find(c=>c.entryYearId===row.entryYearId);
   return <div key={row.entryYearId} data-testid={"multi-cohort-choice-"+row.entryYearId} className="min-w-0 rounded-lg border p-2">
    <label className="flex min-h-11 items-center gap-2 font-bold"><input type="checkbox" checked={!!choice} disabled={!choice&&selected.length>=MAX_MULTI_COHORTS} onChange={e=>setSelected(old=>e.target.checked?[...old,{entryYearId:row.entryYearId,curriculumId:row.chartId!,courseIds:[],recommendedMinimumByCourse:{}}]:old.filter(c=>c.entryYearId!==row.entryYearId))}/>ورودی {row.year?.toLocaleString('fa-IR')||row.entryYearId}</label>
    {choice&&<div className="max-h-64 space-y-2 overflow-auto">
     {row.courses.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
      <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm"><input data-testid={"multi-cohort-course-"+c.id} type="checkbox" checked={choice.courseIds.includes(c.id)} disabled={!choice.courseIds.includes(c.id)&&choice.courseIds.length>=100} onChange={e=>update(row.entryYearId,old=>{
       const next={...old.recommendedMinimumByCourse};if(!e.target.checked)delete next[c.id];
       return {...old,courseIds:e.target.checked?[...old.courseIds,c.id]:old.courseIds.filter(id=>id!==c.id),recommendedMinimumByCourse:next};
      })}/><span className="break-words">{c.name} · <bdi>{c.code}</bdi></span></label>
      {choice.courseIds.includes(c.id)&&<label className="text-xs">حدنصاب <input data-testid={"multi-cohort-minimum-"+c.id} type="number" min={0} max={500} step={1} value={Number.isNaN(choice.recommendedMinimumByCourse[c.id])?'':choice.recommendedMinimumByCourse[c.id]??0} className="min-h-11 w-20 rounded-lg border bg-transparent px-2" onChange={e=>update(row.entryYearId,old=>({...old,recommendedMinimumByCourse:{...old.recommendedMinimumByCourse,[c.id]:e.target.valueAsNumber}}))}/></label>}
     </div>)}
    </div>}
   </div>;
  })}
  <button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={!termId||selected.length<2||selected.some(c=>!c.courseIds.length||Object.values(c.recommendedMinimumByCourse).some(n=>!Number.isInteger(n)||n<0||n>500))||busy} onClick={()=>void run()}>{busy?'در حال بررسی…':'اعتبارسنجی طرح چندورودی'}</button>
  {visible?.error&&<p role="alert">{visible.error}</p>}
  {visible?.data?.ok&&<p role="status">طرح {visible.data.cohorts.length.toLocaleString('fa-IR')} ورودی و {visible.data.uniqueCourseCount.toLocaleString('fa-IR')} درس یکتا معتبر است؛ هنوز هیچ فرمی ایجاد نشده است.</p>}
 </section>;
}
