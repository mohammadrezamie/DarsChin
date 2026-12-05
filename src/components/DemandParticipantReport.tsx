import React, { useEffect, useId, useRef, useState } from 'react';
import { apiRequest } from '../utils/api';
import type { DemandParticipantPage } from '../domain/demand-participants';

const control = 'min-h-11 rounded-xl border border-slate-400 bg-transparent px-3 text-sm disabled:opacity-50';
const positive = { YES:'بله، به گفتهٔ دانشجو', NO:'خیر، به گفتهٔ دانشجو', UNKNOWN:'نامشخص' };

export function DemandParticipantReport({ surveyId }: { surveyId:string }) {
  const filterId=useId();
  const [open,setOpen]=useState(false);
  const [cohort,setCohort]=useState('');
  const [track,setTrack]=useState('');
  const [page,setPage]=useState(1);
  const [rev,setRev]=useState(0);
  const [options,setOptions]=useState<Pick<DemandParticipantPage,'cohortIds'|'declaredTracks'|'hasUndeclared'>>();
  const [result,setResult]=useState<{key:string; data?:DemandParticipantPage; error?:string}>();
  const requestKey=JSON.stringify([surveyId,cohort,track,page,rev]);
  const active=useRef<string|null>(null);
  active.current=open?requestKey:null;
  const trigger=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLElement>(null);

  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const params=new URLSearchParams({page:String(page)});
    if(cohort)params.set('cohort',cohort);
    if(track==='undeclared')params.set('trackState','undeclared');
    else if(track.startsWith('track:'))params.set('track',track.slice(6));
    const stillCurrent=()=>!controller.signal.aborted&&active.current===requestKey;
    void (async()=>{
      try{
        const r=await apiRequest<DemandParticipantPage>('/api/demand/surveys/'+encodeURIComponent(surveyId)+
          '/participants?'+params,{signal:controller.signal});
        if(!stillCurrent())return;
        if(!r.success||!r.data){setResult({key:requestKey,error:r.error||'گزارش دانشجویان دریافت نشد.'});return;}
        const {cohortIds,declaredTracks,hasUndeclared}=r.data;
        setOptions({cohortIds,declaredTracks,hasUndeclared});
        setResult({key:requestKey,data:r.data});
      }catch{if(stillCurrent())setResult({key:requestKey,error:'گزارش دانشجویان دریافت نشد.'});}
    })();
    return ()=>controller.abort();
  },[open,surveyId,cohort,track,page,requestKey]);
  useEffect(()=>{ if(open)panel.current?.focus(); },[open]);

  const close=()=>{
    active.current=null;
    setOpen(false);setCohort('');setTrack('');setPage(1);setOptions(undefined);setResult(undefined);
    trigger.current?.focus();
  };
  const visible=result?.key===requestKey?result:undefined;
  const data=visible?.data;
  return <section aria-label="گزارش خصوصی دانشجویان" tabIndex={-1} ref={panel}
    className="space-y-3 rounded-2xl border border-slate-300 p-4 dark:border-slate-700">
    <h4 className="font-black">ریز درخواست‌های دانشجویان</h4>
    <p className="text-sm leading-6">این گزارش محرمانه است. ورودی و گرایش رسمی از زمان ثبت پاسخ است، نه از وضعیت فعلی پرونده.</p>
    <button ref={trigger} type="button" className={control} aria-expanded={open}
      onClick={()=>open?close():setOpen(true)}>{open?'بستن گزارش خصوصی':'مشاهدهٔ اسامی و درس‌های درخواستی'}</button>
    {open&&<>
      {options&&<div className="flex flex-wrap gap-3">
        <div className="grid gap-1 text-sm"><label htmlFor={filterId+'-cohort'}>ورودی</label>
          <select id={filterId+'-cohort'} className={control} value={cohort} onChange={e=>{setCohort(e.target.value);setTrack('');setPage(1);}}>
            <option value="">همهٔ ورودی‌ها</option>
            {options.cohortIds.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
        <div className="grid gap-1 text-sm"><label htmlFor={filterId+'-track'}>گرایش رسمی</label>
          <select id={filterId+'-track'} className={control} value={track} onChange={e=>{setTrack(e.target.value);setPage(1);}}>
            <option value="">همهٔ گرایش‌ها</option>
            {options.hasUndeclared&&<option value="undeclared">بدون گرایش رسمی</option>}
            {options.declaredTracks.map(x=><option key={x.id} value={'track:'+x.id}>{x.label}</option>)}
          </select>
        </div>
      </div>}
      {!visible&&<p role="status">در حال دریافت گزارش خصوصی…</p>}
      {visible?.error&&<div><p role="alert">{visible.error}</p>
        <button type="button" className={control} onClick={()=>setRev(x=>x+1)}>تلاش دوباره</button></div>}
      {data&&<div className="space-y-3">
        <p role="status">{data.total.toLocaleString('fa-IR')} دانشجو با این فیلترها</p>
        {data.rows.length===0&&<p>در این صفحه پاسخی برای نمایش نیست.</p>}
        <ul className="space-y-2">{data.rows.map((row,i)=><li key={i} className="break-words rounded-xl border border-slate-300 p-3 dark:border-slate-700">
          <p className="font-bold">{row.studentName} · <bdi>{row.studentNumber}</bdi></p>
          <p className="text-sm">ورودی {row.cohortLabel} · {row.declaredTrackLabel??'بدون گرایش رسمی'}</p>
          <p className="text-sm">ترم آخر: {positive[row.anticipatedGraduation]??'نامشخص'}</p>
          <p className="mt-2 text-sm font-bold">درس‌های درخواستی</p>
          {row.courses.length?<ul className="list-inside list-disc text-sm">
            {row.courses.map((course,j)=><li key={j}>{course.name} · <bdi>{course.code}</bdi></li>)}
          </ul>:<p className="text-sm">درس درخواستی ندارد.</p>}
        </li>)}</ul>
        {(page>1||page*data.pageSize<data.total)&&<nav aria-label="صفحه‌های گزارش" className="flex gap-2">
          <button type="button" className={control} disabled={page<=1} onClick={()=>setPage(x=>x-1)}>صفحهٔ قبل</button>
          <button type="button" className={control} disabled={page*data.pageSize>=data.total} onClick={()=>setPage(x=>x+1)}>صفحهٔ بعد</button>
        </nav>}
      </div>}
    </>}
  </section>;
}
