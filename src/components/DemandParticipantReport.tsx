import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { apiRequest } from '../utils/api';
import { participantCsv, DEMAND_PARTICIPANT_EXPORT_MAX, type DemandParticipantFilter, type DemandParticipantPage, type DemandParticipantSort } from '../domain/demand-participants';

import {buildParticipantWorkbook,demandWorkbookMime} from '../domain/demand-workbook';
import {validPrivateParticipantReport} from '../domain/demand-participant-contract';

const control = 'min-h-11 rounded-xl border border-slate-400 bg-transparent px-3 text-sm disabled:opacity-50';
const positive = { YES:'بله، به گفتهٔ دانشجو', NO:'خیر، به گفتهٔ دانشجو', UNKNOWN:'نامشخص' };

export function DemandParticipantReport({ surveyId,groupId,courses=[],shortcut }: { surveyId:string;groupId?:string;courses?:{id:string;name:string}[];shortcut?:{id:string;revision:number} }) {
  const filterId=useId();
  const [open,setOpen]=useState(false);
  const [cohort,setCohort]=useState('');
  const [track,setTrack]=useState('');
  const [page,setPage]=useState(1);
  const [sort,setSort]=useState<DemandParticipantSort>('name');
  const [query,setQuery]=useState('');
  const [queryInput,setQueryInput]=useState('');
  const searchUnapplied=queryInput.trim()!==query;
  const [course,setCourse]=useState('');
  const [includeAnswers,setIncludeAnswers]=useState(false);
  const [responseState,setResponseState]=useState<''|'with-courses'|'without-courses'>('');
  const [graduation,setGraduation]=useState<''|'YES'|'NO'|'UNKNOWN'>('');
  const [exporting,setExporting]=useState(false);
  const [exportError,setExportError]=useState('');
  const exportRequest=useRef<AbortController|null>(null);
  const [rev,setRev]=useState(0);
  const [options,setOptions]=useState<Pick<DemandParticipantPage,'cohortIds'|'declaredTracks'|'hasUndeclared'>>();
  const [result,setResult]=useState<{key:string; data?:DemandParticipantPage&{uniqueStudentCount?:number}; error?:string}>();
  const reportId=groupId||surveyId;
  const reportBase=groupId?'/api/demand/multi-cohort-groups/'+encodeURIComponent(groupId):'/api/demand/surveys/'+encodeURIComponent(surveyId);
  const requestKey=JSON.stringify([reportBase,cohort,track,query,course,graduation,responseState,includeAnswers,sort,page,rev]);
  const active=useRef<string|null>(null);
  active.current=open?requestKey:null;
  const trigger=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLElement>(null);
  const resultsHeading=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{if(shortcut){setOpen(true);setCourse(shortcut.id);setQuery('');setQueryInput('');setCohort('');setTrack('');setGraduation('');setResponseState('');setIncludeAnswers(false);setSort('name');setPage(1);}},[shortcut]);
  useEffect(()=>()=>{exportRequest.current?.abort();},[]);
  useLayoutEffect(()=>{exportRequest.current?.abort();setExporting(false);setExportError('');},[requestKey,open,searchUnapplied]);
  const makeFilter=():DemandParticipantFilter=>({page,sort,cohort:cohort||undefined,track:track.startsWith('track:')?track.slice(6):undefined,trackState:track==='undeclared'?'undeclared':undefined,query:query.trim()||undefined,course:course||undefined,graduation:graduation||undefined,responseState:responseState||undefined});
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const stillCurrent=()=>!controller.signal.aborted&&active.current===requestKey;
    void (async()=>{
      try{
        const r=await apiRequest<DemandParticipantPage&{uniqueStudentCount?:number}>(reportBase+
          '/participants',{method:'POST',body:JSON.stringify({...makeFilter(),includeAnswers:includeAnswers||undefined}),signal:controller.signal});
        if(!stillCurrent())return;
        if(!r.success||!validPrivateParticipantReport(r.data,{surveyId,groupId,page,includeAnswers,filter:makeFilter()})){setOptions(undefined);setResult({key:requestKey,error:r.error||'گزارش خصوصی با محدودهٔ انتخاب‌شده سازگار نیست؛ دوباره تلاش کنید.'});return;}
        const {cohortIds,declaredTracks,hasUndeclared}=r.data;
        setOptions({cohortIds,declaredTracks,hasUndeclared});
        setResult({key:requestKey,data:r.data});
      }catch{if(stillCurrent()){setOptions(undefined);setResult({key:requestKey,error:'گزارش دانشجویان دریافت نشد.'});}}
    })();
    return ()=>controller.abort();
  },[open,reportBase,cohort,track,page,requestKey]);
  useEffect(()=>{ if(open)panel.current?.focus(); },[open]);

  // Activating a pager or retry removes that button when the new request
  // starts. Move focus to a stable, non-sensitive heading before the update.
  const focusResults=()=>resultsHeading.current?.focus();
  const turnPage=(delta:-1|1)=>{focusResults();setPage(current=>current+delta);};
  const retry=()=>{focusResults();setRev(current=>current+1);};

  const close=()=>{
    active.current=null;exportRequest.current?.abort();setQuery('');setQueryInput('');setCourse('');setGraduation('');setResponseState('');setIncludeAnswers(false);setSort('name');
    setOpen(false);setCohort('');setTrack('');setPage(1);setOptions(undefined);setResult(undefined);
    trigger.current?.focus();
  };
  const download=async(format:'csv'|'xlsx')=>{
    if(searchUnapplied||exporting)return;
    exportRequest.current?.abort();const controller=new AbortController();exportRequest.current=controller;
    setExporting(true);setExportError('');
    const current=()=>!controller.signal.aborted&&active.current===requestKey&&exportRequest.current===controller;
    try{
      const r=await apiRequest<DemandParticipantPage&{surveyId?:string;groupId?:string;uniqueStudentCount?:number}>(reportBase+'/participants/export',{method:'POST',body:JSON.stringify(makeFilter()),signal:controller.signal});
      if(!current())return;
      if(!r.success||!validPrivateParticipantReport(r.data,{surveyId,groupId,page,exporting:true,filter:makeFilter()})){setExportError(r.error||'فایل گزارش با محدودهٔ انتخاب‌شده سازگار نیست.');return;}
      const blob=format==='xlsx'?new Blob([buildParticipantWorkbook(reportId,r.data.rows,course||undefined,groupId?r.data.uniqueStudentCount:undefined)],{type:demandWorkbookMime}):new Blob([participantCsv(r.data.rows,course||undefined)],{type:'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      try{const a=document.createElement('a');a.href=url;a.download='darschin-participants.'+format;document.body.appendChild(a);a.click();a.remove();}finally{window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
    }catch{if(current())setExportError('فایل گزارش دریافت نشد.');}finally{if(current())setExporting(false);}
  };
  const visible=result?.key===requestKey?result:undefined;
  const data=visible?.data;
  return <section id="demand-participant-report" aria-label="گزارش خصوصی دانشجویان" tabIndex={-1} ref={panel}
    className="space-y-3 rounded-2xl border border-slate-300 p-4 dark:border-slate-700">
    <h4 className="font-black">ریز درخواست‌های دانشجویان</h4>
    <p className="text-sm leading-6">این گزارش محرمانه است. ورودی و گرایش رسمی از زمان ثبت پاسخ است، نه از وضعیت فعلی پرونده.{groupId&&' یک دانشجو ممکن است در چند سابقهٔ تاریخی حضور داشته باشد؛ تعداد کل دانشجویان یکتا و تفکیک زیر بر اساس سوابق پاسخ است.'}</p>
    <button ref={trigger} type="button" className={control} aria-expanded={open}
      onClick={()=>open?close():setOpen(true)}>{open?'بستن گزارش خصوصی':'مشاهدهٔ اسامی و درس‌های درخواستی'}</button>
    {open&&<>
      <div className="flex flex-wrap gap-3">
        <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();setQuery(queryInput.trim());setPage(1);}}><label className="grid gap-1 text-sm">نام یا شماره دانشجویی<input className={control} type="search" maxLength={120} value={queryInput} onChange={e=>setQueryInput(e.target.value)}/></label><button type="submit" className={control}>جست‌وجو</button></form>
        <label className="grid gap-1 text-sm">درس درخواستی<select className={control} value={course} onChange={e=>{setCourse(e.target.value);setPage(1);}}><option value="">همه دروس</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">وضعیت پاسخ<select className={control} value={responseState} onChange={e=>{setResponseState(e.target.value as typeof responseState);setPage(1);}}><option value="">همهٔ پاسخ‌های ثبت‌شده</option><option value="with-courses">با درس درخواستی معتبر</option><option value="without-courses">بدون درس درخواستی معتبر</option></select></label>
        <label className="grid gap-1 text-sm">ترتیب دانشجویان<select className={control} value={sort} onChange={e=>{setSort(e.target.value as DemandParticipantSort);setPage(1);}}><option value="name">نام دانشجو</option><option value="courses-desc">بیشترین دروس درخواستی</option><option value="recent">جدیدترین پاسخ</option></select></label>
        <label className="grid gap-1 text-sm">ترم آخر<select className={control} value={graduation} onChange={e=>{setGraduation(e.target.value as typeof graduation);setPage(1);}}><option value="">همه</option><option value="YES">بله</option><option value="NO">خیر</option><option value="UNKNOWN">نامشخص</option></select></label>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-300">این فیلتر فقط پاسخ‌های ثبت‌شده را بررسی می‌کند؛ دانشجویان بدون پاسخ در این گزارش شمارش نمی‌شوند.</p>
      <button type="button" className={control} onClick={()=>{setQuery('');setQueryInput('');setCohort('');setTrack('');setCourse('');setGraduation('');setResponseState('');setIncludeAnswers(false);setSort('name');setPage(1);}}>پاک‌کردن همهٔ فیلترها</button>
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
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeAnswers} onChange={e=>setIncludeAnswers(e.target.checked)}/> نمایش پاسخ‌های اختصاصی این صفحه (محرمانه)</label>
      <h5 ref={resultsHeading} tabIndex={-1} className="scroll-mt-24 rounded-sm text-sm font-bold focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-teal-600">نتایج گزارش خصوصی · صفحهٔ {page.toLocaleString('fa-IR')}</h5>
      {!visible&&<p role="status">در حال دریافت گزارش خصوصی…</p>}
      {visible?.error&&<div><p role="alert">{visible.error}</p>
        <button type="button" className={control} onClick={retry}>تلاش دوباره</button></div>}
      {data&&<div className="space-y-3">
        <p role="status">{(data.uniqueStudentCount??data.total).toLocaleString('fa-IR')} دانشجو با این فیلترها{groupId&&data.uniqueStudentCount!==undefined&&data.uniqueStudentCount!==data.total&&` (${data.total.toLocaleString('fa-IR')} سابقهٔ پاسخ)`}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={searchUnapplied||exporting||data.total>DEMAND_PARTICIPANT_EXPORT_MAX} onClick={()=>void download('xlsx')}>دریافت اکسل فیلترشده</button>
          <button type="button" className={control} disabled={searchUnapplied||exporting||data.total>DEMAND_PARTICIPANT_EXPORT_MAX} onClick={()=>void download('csv')}>دریافت CSV فیلترشده</button>
        </div>
        {searchUnapplied&&<p role="status" className="text-sm">برای خروجی، ابتدا جست‌وجو را اعمال کنید. فهرست هنوز بر اساس فیلتر قبلی است.</p>}
        {exportError&&<p role="alert">{exportError}</p>}
        {data.total>DEMAND_PARTICIPANT_EXPORT_MAX&&<p>برای خروجی، فیلترها را محدودتر کنید.</p>}
        {!!data.groups?.length&&<div aria-label="تفکیک ورودی و گرایش" className="space-y-2">
          {[...new Set(data.groups.map(g=>g.cohortId))].map(id=>{
            const groups=data.groups.filter(g=>g.cohortId===id);
            return <div key={id} className="rounded-xl border p-3 dark:border-slate-700">
              <button type="button" className={control} onClick={()=>{setCohort(id);setTrack('');setPage(1);}}>ورودی {groups[0].cohortLabel} · {groups.reduce((n,g)=>n+g.count,0).toLocaleString('fa-IR')} {groupId?'سابقهٔ پاسخ':'نفر'}</button>
              <div className="mt-2 flex flex-wrap gap-2">{groups.map(g=><button type="button" className={control} key={g.trackId||'undeclared'} onClick={()=>{setCohort(id);setTrack(g.trackId?'track:'+g.trackId:'undeclared');setPage(1);}}>{g.trackLabel||'بدون گرایش رسمی'} · {g.count.toLocaleString('fa-IR')} {groupId?'سابقهٔ پاسخ':'نفر'}</button>)}</div>
            </div>;
          })}
        </div>}
        {data.rows.length===0&&<p>در این صفحه پاسخی برای نمایش نیست.</p>}
        <ul className="space-y-2">{data.rows.map((row,i)=><li key={i} className="break-words rounded-xl border border-slate-300 p-3 dark:border-slate-700">
          <p className="font-bold">{row.studentName} · <bdi>{row.studentNumber}</bdi></p>
          <p className="text-sm">رشته: {row.majorLabel||'نامشخص'} · مقطع: {row.degreeLabel||'نامشخص'}</p>
          <p className="text-sm">ورودی {row.cohortLabel} · {row.declaredTrackLabel??'بدون گرایش رسمی'}</p>
          <p className="text-sm">ترم آخر: {positive[row.anticipatedGraduation]??'نامشخص'}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">آخرین ویرایش: <time dateTime={row.updatedAt}>{Number.isFinite(Date.parse(row.updatedAt))?new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(new Date(row.updatedAt)):'نامشخص'}</time></p>
          <p className="mt-2 text-sm font-bold">درس‌های درخواستی · {row.courses.length.toLocaleString('fa-IR')} درس</p>
          {row.courses.length?<ul className="list-inside list-disc text-sm">
            {row.courses.map((course,j)=><li key={j}>{course.name} · <bdi>{course.code}</bdi></li>)}
          </ul>:<p className="text-sm">درس درخواستی ندارد.</p>}
          {includeAnswers&&<div className="mt-3 space-y-2 border-t pt-2"><p className="text-sm font-bold">پاسخ‌های اختصاصی فرم</p>{row.questionAnswersUnavailable?<p className="text-sm">پاسخ‌های تاریخی قابل اعتبارسنجی نیستند.</p>:row.questionAnswers?.length?<dl className="space-y-2">{row.questionAnswers.map((answer,j)=><div key={j}><dt className="text-sm font-medium">{answer.title}</dt><dd className="whitespace-pre-wrap break-words text-sm">{answer.values.join(' · ')}</dd></div>)}</dl>:<p className="text-sm">پاسخ اختصاصی ثبت نشده است.</p>}</div>}
        </li>)}</ul>
        {(page>1||page*data.pageSize<data.total)&&<nav aria-label="صفحه‌های گزارش" className="flex gap-2">
          <button type="button" className={control} disabled={page<=1} onClick={()=>turnPage(-1)}>صفحهٔ قبل</button>
          <button type="button" className={control} disabled={page*data.pageSize>=data.total} onClick={()=>turnPage(1)}>صفحهٔ بعد</button>
        </nav>}
      </div>}
    </>}
  </section>;
}
