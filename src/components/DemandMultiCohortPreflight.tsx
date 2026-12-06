import React,{useEffect,useRef,useState} from 'react';
import {apiRequest} from '../utils/api';
import type {DemandAudienceScope,previewDemandAudience} from '../domain/demand-cohort-charts';
import {MAX_MULTI_COHORTS,type MultiCohortChoice,type MultiCohortPreflight,type MultiCohortDraft} from '../domain/demand-multi-cohort';

export function DemandMultiCohortPreflight({scope,termId,cohorts}:{scope:DemandAudienceScope;termId:string;cohorts:ReturnType<typeof previewDemandAudience>['cohorts']}){
 const ready=cohorts.filter(c=>c.status==='ready'&&c.chartId);
 const [selected,setSelected]=useState<MultiCohortChoice[]>([]);
 const [result,setResult]=useState<{key:string;data?:MultiCohortPreflight;error?:string}>();
 const [busy,setBusy]=useState(false);
 const [title,setTitle]=useState('');
 const [editing,setEditing]=useState<{id:string;revision:number}|undefined>();
 const [drafts,setDrafts]=useState<MultiCohortDraft[]>([]);
 const [listError,setListError]=useState('');
 const [saveMessage,setSaveMessage]=useState('');
 const [listRevision,setListRevision]=useState(0);
 const request=useRef<AbortController|null>(null);
 const key=JSON.stringify([scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId,termId,selected]);
 useEffect(()=>{request.current?.abort();setBusy(false);return()=>request.current?.abort();},[key]);
 const visible=result?.key===key?result:undefined;
 useEffect(()=>{
  if(!termId)return;
  const controller=new AbortController();
  const params=new URLSearchParams({universityId:scope.universityId,campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,targetTermId:termId});
  setListError('');
  void (async()=>{try{const r=await apiRequest<MultiCohortDraft[]>('/api/demand/multi-cohort-drafts?'+params,{signal:controller.signal});
    if(!controller.signal.aborted){if(r.success&&Array.isArray(r.data))setDrafts(r.data);else setListError(r.error||'طرح‌های ذخیره‌شده دریافت نشدند.');}
  }catch{if(!controller.signal.aborted)setListError('طرح‌های ذخیره‌شده دریافت نشدند.');}})();
  return()=>controller.abort();
 },[scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId,termId,listRevision]);
 const save=async()=>{
  if(!visible?.data?.ok||title.trim().length<5||busy)return;
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setSaveMessage('');
  try{
   const r=await apiRequest<MultiCohortDraft>('/api/demand/multi-cohort-drafts'+(editing?'/'+encodeURIComponent(editing.id):''),{method:editing?'PUT':'POST',body:JSON.stringify({universityId:scope.universityId,campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,targetTermId:termId,cohorts:selected,title:title.trim(),...(editing?{expectedRevision:editing.revision}:{})}),signal:controller.signal});
   if(!controller.signal.aborted){setSaveMessage(r.success&&r.data?'طرح ذخیره شد؛ هنوز منتشر نشده است.':r.error||'طرح ذخیره نشد.');if(r.success&&r.data){setEditing({id:r.data.id,revision:r.data.revision??1});setListRevision(n=>n+1);}}
  }catch{if(!controller.signal.aborted)setSaveMessage('طرح ذخیره نشد؛ فهرست را دوباره بررسی کنید.');}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 const restore=(draft:MultiCohortDraft)=>{
  const valid=draft.cohorts.every(c=>ready.some(row=>row.entryYearId===c.entryYearId&&row.chartId===c.curriculumId&&c.courseIds.every(id=>row.courses.some(course=>course.id===id))));
  if(!valid){setSaveMessage('چارت یا درس‌های این طرح تغییر کرده‌اند؛ طرح قبلی حفظ شده است.');return;}
  request.current?.abort();setEditing({id:draft.id,revision:draft.revision??1});setTitle(draft.title);setSelected(structuredClone(draft.cohorts));setResult(undefined);setSaveMessage('طرح بازیابی شد؛ برای استفاده دوباره اعتبارسنجی کنید.');
 };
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
  <p className="text-sm leading-6">برای هر ورودی درس‌های همان چارت و حدنصاب مستقل را مشخص کنید. طرح می‌تواند ذخیره شود؛ هنوز هیچ فرم دانشجویی ایجاد یا منتشر نمی‌شود. دامنهٔ این ابزار نیازسنجی عمومی است.</p>
  {listError&&<p role="alert">{listError}</p>}
  {editing&&<div className="flex flex-wrap items-center gap-2 text-sm"><span>ویرایش طرح ذخیره‌شده · نسخه {editing.revision.toLocaleString('fa-IR')}</span><button type="button" className="min-h-11 rounded-lg border px-3" disabled={busy} onClick={()=>{setEditing(undefined);setTitle('');setSelected([]);setResult(undefined);setSaveMessage('');}}>شروع طرح جدید</button></div>}
  {!!drafts.length&&<div className="space-y-2"><h5 className="font-bold">طرح‌های ذخیره‌شده</h5>{drafts.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"><span className="min-w-0 break-words">{d.title} · {d.cohorts.length.toLocaleString('fa-IR')} ورودی</span><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" disabled={busy} onClick={()=>restore(d)}>بازکردن طرح</button></div>)}</div>}
  {ready.length<2?<p className="text-sm">حداقل دو چارت فعال با درس قابل انتخاب لازم است.</p>:ready.map(row=>{
   const choice=selected.find(c=>c.entryYearId===row.entryYearId);
   return <div key={row.entryYearId} data-testid={"multi-cohort-choice-"+row.entryYearId} className="min-w-0 rounded-lg border p-2">
    <label className="flex min-h-11 items-center gap-2 font-bold"><input type="checkbox" checked={!!choice} disabled={busy||(!choice&&selected.length>=MAX_MULTI_COHORTS)} onChange={e=>setSelected(old=>e.target.checked?[...old,{entryYearId:row.entryYearId,curriculumId:row.chartId!,courseIds:[],recommendedMinimumByCourse:{}}]:old.filter(c=>c.entryYearId!==row.entryYearId))}/>ورودی {row.year?.toLocaleString('fa-IR')||row.entryYearId}</label>
    {choice&&<div className="max-h-64 space-y-2 overflow-auto">
     {row.courses.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
      <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm"><input data-testid={"multi-cohort-course-"+c.id} type="checkbox" checked={choice.courseIds.includes(c.id)} disabled={busy||(!choice.courseIds.includes(c.id)&&choice.courseIds.length>=100)} onChange={e=>update(row.entryYearId,old=>{
       const next={...old.recommendedMinimumByCourse};if(!e.target.checked)delete next[c.id];
       return {...old,courseIds:e.target.checked?[...old.courseIds,c.id]:old.courseIds.filter(id=>id!==c.id),recommendedMinimumByCourse:next};
      })}/><span className="break-words">{c.name} · <bdi>{c.code}</bdi></span></label>
      {choice.courseIds.includes(c.id)&&<label className="text-xs">حدنصاب <input data-testid={"multi-cohort-minimum-"+c.id} type="number" disabled={busy} min={0} max={500} step={1} value={Number.isNaN(choice.recommendedMinimumByCourse[c.id])?'':choice.recommendedMinimumByCourse[c.id]??0} className="min-h-11 w-20 rounded-lg border bg-transparent px-2" onChange={e=>update(row.entryYearId,old=>({...old,recommendedMinimumByCourse:{...old.recommendedMinimumByCourse,[c.id]:e.target.valueAsNumber}}))}/></label>}
     </div>)}
    </div>}
   </div>;
  })}
  <button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={!termId||selected.length<2||selected.some(c=>!c.courseIds.length||Object.values(c.recommendedMinimumByCourse).some(n=>!Number.isInteger(n)||n<0||n>500))||busy} onClick={()=>void run()}>{busy?'در حال بررسی…':'اعتبارسنجی طرح چندورودی'}</button>
  {visible?.error&&<p role="alert">{visible.error}</p>}
  {visible?.data?.ok&&<div className="space-y-2"><label className="block text-sm">عنوان طرح<input value={title} disabled={busy} maxLength={160} onChange={e=>setTitle(e.target.value)} className="darschin-field mt-1 min-h-11"/></label><button type="button" disabled={busy||title.trim().length<5} className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" onClick={()=>void save()}>{editing?'ذخیره تغییرات طرح':'ذخیره طرح چندورودی'}</button></div>}
  {saveMessage&&<p className="text-sm" aria-live="polite">{saveMessage}</p>}
  {visible?.data?.ok&&<p role="status">طرح {visible.data.cohorts.length.toLocaleString('fa-IR')} ورودی و {visible.data.uniqueCourseCount.toLocaleString('fa-IR')} درس یکتا معتبر است؛ هنوز هیچ فرمی ایجاد نشده است.</p>}
 </section>;
}
