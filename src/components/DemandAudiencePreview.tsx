import React, { useEffect, useState } from 'react';
import { apiRequest } from '../utils/api';
import type { DemandAudienceScope, previewDemandAudience } from '../domain/demand-cohort-charts';

type Preview = ReturnType<typeof previewDemandAudience>;
const labels = {
  ready:'چارت فعال',
  'no-courses':'چارت فعال، بدون درس قابل انتخاب',
  ambiguous:'چند چارت فعال؛ نیاز به بررسی',
  unavailable:'بدون چارت فعالِ یکتا',
};

export function DemandAudiencePreview({scope}:{scope:DemandAudienceScope}) {
  const [open,setOpen]=useState(false);
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<{data?:Preview;error?:string}>();
  const {universityId,campusId,degreeLevelId,majorId}=scope;
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const params=new URLSearchParams({universityId,campusId,degreeLevelId,majorId});
    void (async()=>{
      try{
        const r=await apiRequest<Preview>('/api/demand/audience-preview?'+params,{signal:controller.signal});
        if(controller.signal.aborted)return;
        setResult(r.success&&r.data?{data:r.data}:{error:r.error||'پیش‌نمایش ورودی‌ها دریافت نشد.'});
      }catch{if(!controller.signal.aborted)setResult({error:'پیش‌نمایش ورودی‌ها دریافت نشد.'});}
    })();
    return ()=>controller.abort();
  },[open,retry,universityId,campusId,degreeLevelId,majorId]);

  return <section aria-label="پیش‌نمایش چارت ورودی‌ها" className="space-y-2 rounded-xl border border-slate-300 p-3 dark:border-slate-700">
    <button type="button" aria-expanded={open} className="min-h-11 rounded-lg border px-3 text-sm font-bold"
      onClick={()=>{setResult(undefined);setOpen(x=>!x);}}>{open?'بستن مقایسهٔ ورودی‌ها':'مقایسهٔ چارت ورودی‌های این رشته'}</button>
    {open&&<>
      <p className="text-sm leading-6">تعداد درس‌های قابل انتخاب از چارت هر ورودی برای نیازسنجی عمومی؛ نه تعداد دانشجو. این پیش‌نمایش فرم چندورودی نمی‌سازد.</p>
      {!result&&<p role="status">در حال دریافت چارت ورودی‌ها…</p>}
      {result?.error&&<><p role="alert">{result.error}</p>
        <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={()=>{setResult(undefined);setRetry(n=>n+1);}}>تلاش دوباره</button></>}
      {result?.data?.cohorts.length===0&&<p role="status">چارتی برای این رشته پیدا نشد.</p>}
      {result?.data&&<ul className="grid gap-2 sm:grid-cols-2">{result.data.cohorts.map(row=><li key={row.entryYearId}
        className="break-words rounded-lg border border-slate-300 p-2 text-sm dark:border-slate-700">
        <p className="font-bold">{row.year===null?'سال ورود نامشخص':'ورودی '+row.year.toLocaleString('fa-IR')}</p>
        <p>{labels[row.status]}</p>
        {row.chartName&&<p>{row.chartName}{row.chartVersion&&<> · <bdi>{row.chartVersion}</bdi></>}</p>}
        {row.courseCount!==null&&<p aria-label="تعداد درس‌های قابل انتخاب">{row.courseCount.toLocaleString('fa-IR')} درس</p>}
      </li>)}</ul>}
    </>}
  </section>;
}
