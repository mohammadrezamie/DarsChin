import React, { useEffect, useState } from 'react';
import { apiRequest } from '../utils/api';
import { DemandMultiCohortPreflight } from './DemandMultiCohortPreflight';
import { readDemandAudiencePreview, type DemandAudienceScope, type previewDemandAudience } from '../domain/demand-cohort-charts';

type Preview = ReturnType<typeof previewDemandAudience>;
const labels = {
  ready:'چارت فعال',
  'no-courses':'چارت فعال، بدون درس قابل انتخاب',
  ambiguous:'چند چارت فعال؛ نیاز به بررسی',
  unavailable:'بدون چارت فعالِ یکتا',
};

export function DemandAudiencePreview({scope,termId='',tracks=[],onCreated}:{scope:DemandAudienceScope;termId?:string;tracks?:{id:string;name:string}[];onCreated?:()=>void}) {
  const [open,setOpen]=useState(false);
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<{data?:Preview;error?:string}>();
  const [collapsedTerm,setCollapsedTerm]=useState(termId);
  const panelId=React.useId();
  const ready=!!result?.data;
  const {universityId,campusId,degreeLevelId,majorId}=scope;
  useEffect(()=>{
    if(!open||ready)return;
    const controller=new AbortController();
    const params=new URLSearchParams({universityId,campusId,degreeLevelId,majorId});
    void (async()=>{
      try{
        const r=await apiRequest<unknown>('/api/demand/audience-preview?'+params,{signal:controller.signal});
        if(controller.signal.aborted)return;
        const data=r.success?readDemandAudiencePreview(r.data):null;
        setResult(data?{data}:{error:r.success?'پاسخ پیش‌نمایش چارت ورودی‌ها کامل یا معتبر نیست.':r.error||'پیش‌نمایش ورودی‌ها دریافت نشد.'});
      }catch{if(!controller.signal.aborted)setResult({error:'پیش‌نمایش ورودی‌ها دریافت نشد.'});}
    })();
    return ()=>controller.abort();
  },[open,ready,retry,universityId,campusId,degreeLevelId,majorId]);

  const sameCourseCohorts=new Map<string,number>();
  for(const row of result?.data?.cohorts??[])for(const course of row.courses??[])
    sameCourseCohorts.set(course.id,(sameCourseCohorts.get(course.id)??0)+1);

  return <section aria-label="پیش‌نمایش چارت ورودی‌ها" className="space-y-2 rounded-xl border border-slate-300 p-3 dark:border-slate-700">
    <button type="button" aria-expanded={open} aria-controls={panelId} className="min-h-11 rounded-lg border px-3 text-sm font-bold"
      onClick={()=>{
        if(!ready)setResult(undefined);
        if(open)setCollapsedTerm(termId);
        setOpen(!open);
      }}>{open?'بستن مقایسهٔ ورودی‌ها':'مقایسهٔ چارت ورودی‌های این رشته'}</button>
    <div id={panelId} hidden={!open}>
    {(open||ready)&&<div className="space-y-2">
      <p className="text-sm leading-6">درس‌های قابل انتخاب از چارت هر ورودی برای نیازسنجی عمومی؛ نه تعداد دانشجو. این پیش‌نمایش فرم چندورودی نمی‌سازد.</p>
      {!result&&<p role="status">در حال دریافت چارت ورودی‌ها…</p>}
      {result?.error&&<><p role="alert">{result.error}</p>
        <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={()=>{setResult(undefined);setRetry(n=>n+1);}}>تلاش دوباره</button></>}
      {result?.data?.cohorts.length===0&&<p role="status">چارتی برای این رشته پیدا نشد.</p>}
      {result?.data&&<ul className="grid gap-2 sm:grid-cols-2">{result.data.cohorts.map(row=><li key={row.entryYearId} data-testid={'demand-audience-cohort-'+row.entryYearId}
        className="break-words rounded-lg border border-slate-300 p-2 text-sm dark:border-slate-700">
        <p className="font-bold">{row.year===null?'سال ورود نامشخص':'ورودی '+row.year.toLocaleString('fa-IR')}</p>
        <p>{labels[row.status]}</p>
        {row.chartName&&<p>{row.chartName}{row.chartVersion&&<> · <bdi>{row.chartVersion}</bdi></>}</p>}
        {row.courseCount!==null&&<p aria-label="تعداد درس‌های قابل انتخاب">{row.courseCount.toLocaleString('fa-IR')} درس</p>}
        {!!row.courses?.length&&<details className="mt-2">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">نمایش درس‌های این چارت</summary>
          <ul aria-label="درس‌های قابل انتخاب این چارت" tabIndex={0} className="max-h-56 divide-y overflow-auto rounded-md border px-2">
            {row.courses.map(course=>{
              const others=(sameCourseCohorts.get(course.id)??1)-1;
              return <li key={course.id} className="grid gap-1 py-2">
                <span>{course.name}</span>
                {course.code&&<bdi dir="ltr" className="justify-self-start text-xs">{course.code}</bdi>}
                {others>0&&<small>مشترک با {others.toLocaleString('fa-IR')} ورودی دیگر در این پیش‌نمایش</small>}
              </li>;
            })}
          </ul>
        </details>}
      </li>)}</ul>}
      {/* Collapse is only a visibility change. The parent still remounts this workspace for a different account or academic scope. */}
      {result?.data&&(open||collapsedTerm===termId)&&<DemandMultiCohortPreflight key={JSON.stringify([scope,termId,result.data.cohorts])} scope={scope} termId={termId} cohorts={result.data.cohorts} tracks={tracks} onCreated={onCreated}/>}
    </div>}
    </div>
  </section>;
}
