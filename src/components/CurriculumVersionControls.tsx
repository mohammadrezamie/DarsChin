import React,{useEffect,useRef,useState} from 'react';
import type { Curriculum } from '../types';
import { sameCurriculumScope } from '../domain/student-curriculum';
import { apiRequest } from '../utils/api';

export interface PinPreview {
  curriculumId:string; version:string; pending:number; alreadyPinned:number;
  invalidPins:number; duplicateProfiles:number; plan:string;
}
export function activeVersionsFor(chart:Curriculum,charts:readonly Curriculum[]):Curriculum[]{
  return charts.filter(row=>row.status==='active'&&sameCurriculumScope(row,chart));
}
export function validPinPreview(value:unknown,chart:Curriculum):value is PinPreview{
  if(!value||typeof value!=='object')return false;
  const p=value as PinPreview;
  return p.curriculumId===chart.id&&p.version===chart.version&&
    [p.pending,p.alreadyPinned,p.invalidPins,p.duplicateProfiles].every(n=>Number.isSafeInteger(n)&&n>=0)&&
    typeof p.plan==='string'&&/^[a-f0-9]{64}$/.test(p.plan);
}

export function CurriculumVersionControls({chart,charts,hasCourses,onReplaced,demo=false}:{
  chart:Curriculum;charts:readonly Curriculum[];hasCourses:boolean;
  onReplaced:(next:Curriculum,previousId:string)=>void;demo?:boolean;
}){
  const [preview,setPreview]=useState<PinPreview|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const pendingRef=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const active=activeVersionsFor(chart,charts);
  const uniqueActive=active.length===1;
  const pinAllowed=chart.status==='active'&&uniqueActive&&active[0].id===chart.id;
  const replacement=chart.status==='draft'&&uniqueActive?active[0]:undefined;
  const begin=()=>{
    if(pendingRef.current||demo)return false;
    pendingRef.current=true;setBusy(true);setNotice('');return true;
  };
  const end=()=>{pendingRef.current=false;if(mounted.current)setBusy(false);};
  const inspect=async()=>{
    if(!pinAllowed||!begin())return;
    setPreview(null);
    try{
      const answer=await apiRequest<PinPreview>('/api/curriculum/'+encodeURIComponent(chart.id)+'/pin-legacy-profiles',{
        method:'POST',body:JSON.stringify({mode:'preview'}),
      });
      if(!mounted.current)return;
      if(answer.success&&validPinPreview(answer.data,chart))setPreview(answer.data);
      else setNotice(answer.error||'پیش‌نمایش معتبر دریافت نشد.');
    }catch{if(mounted.current)setNotice('دریافت پیش‌نمایش ممکن نشد.');}finally{end();}
  };
  const apply=async()=>{
    if(!pinAllowed||!preview||!validPinPreview(preview,chart)||!preview.pending||
      preview.invalidPins||preview.duplicateProfiles||pendingRef.current||demo)return;
    if(!window.confirm('نسخهٔ فعلی برای '+preview.pending.toLocaleString('fa-IR')+' پرونده تثبیت شود؟ مقررات یا سال ورود تغییر نمی‌کند.'))return;
    if(!begin())return;
    const expectedPlan=preview.plan;
    setPreview(null);
    try{
      const answer=await apiRequest<PinPreview&{pinned:number}>('/api/curriculum/'+encodeURIComponent(chart.id)+'/pin-legacy-profiles',{
        method:'POST',body:JSON.stringify({mode:'apply',expectedPlan}),
      });
      if(!mounted.current)return;
      if(answer.success&&validPinPreview(answer.data,chart)&&answer.data.pinned===preview.pending){
        setNotice('تثبیت نسخه برای '+answer.data.pinned.toLocaleString('fa-IR')+' پرونده تأیید شد.');
      }else setNotice((answer.error||'نتیجهٔ تثبیت نسخه تأیید نشد.')+' پیش از تلاش دوباره، پیش‌نمایش تازه بگیر.');
    }catch{if(mounted.current)setNotice('نتیجهٔ ذخیره مشخص نیست؛ پیش‌نمایش تازه بگیر.');}finally{end();}
  };
  const replace=async()=>{
    if(!replacement||!hasCourses||pendingRef.current||demo)return;
    if(!window.confirm('نسخهٔ '+replacement.version+' آرشیو و نسخهٔ '+chart.version+' فعال شود؟ پرونده‌های موجود در نسخهٔ تثبیت‌شده خود باقی می‌مانند. همهٔ پرونده‌ها باید نسخه معتبر داشته باشند و نیازسنجی باز یا پیش‌نویس نباید وجود داشته باشد.'))return;
    if(!begin())return;
    try{
      const answer=await apiRequest<Curriculum>('/api/curriculum/'+encodeURIComponent(chart.id),{
        method:'PUT',body:JSON.stringify({status:'active',replaceActiveId:replacement.id,retainExistingPins:true}),
      });
      if(answer.success&&answer.data?.id===chart.id&&answer.data.status==='active'&&
        sameCurriculumScope(answer.data,chart)&&answer.data.version===chart.version){
        onReplaced(answer.data,replacement.id);
        if(mounted.current)setNotice('نسخهٔ جدید فعال شد.');
      }else if(mounted.current)setNotice(answer.error||'جایگزینی تأیید نشد؛ وضعیت چارت‌ها را دوباره بررسی کن.');
    }catch{if(mounted.current)setNotice('نتیجهٔ ذخیره مشخص نیست؛ وضعیت چارت‌ها را دوباره بررسی کن.');}finally{end();}
  };
  if(chart.status==='archived')return null;
  if(chart.status==='draft'&&!active.length)return null;
  return <section aria-label="مدیریت نسخه چارت" className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
    <h3 className="text-sm font-bold">مدیریت نسخه چارت</h3>
    {demo?<p className="text-xs leading-6">این عملیات مدیریتی در دمو اجرا نمی‌شود و به سرور واقعی نیاز دارد.</p>:
      !uniqueActive?<p role="alert" className="text-xs leading-6">چارت فعال یکتا نیست؛ پیش از عملیات، تداخل نسخه‌ها را بررسی کن.</p>:
      pinAllowed?<div className="space-y-3">
        <p className="text-xs leading-6">پرونده‌های قدیمی فقط به همین نسخه متصل می‌شوند. ابتدا تعداد پرونده‌ها و ناسازگاری‌ها را بررسی کن.</p>
        <button type="button" disabled={busy} onClick={()=>void inspect()} className="min-h-11 rounded-xl border border-slate-400 px-4 text-xs font-bold disabled:opacity-50">دریافت پیش‌نمایش تثبیت نسخه</button>
        {preview&&<div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            {([['نیازمند تثبیت',preview.pending],['تثبیت‌شده',preview.alreadyPinned],['نسخه نامعتبر',preview.invalidPins],['پرونده تکراری',preview.duplicateProfiles]] as const).map(([label,count])=><div key={label}><dt>{label}</dt><dd className="mt-1 text-lg font-bold tabular-nums">{count.toLocaleString('fa-IR')}</dd></div>)}
          </dl>
          <button type="button" disabled={busy||!preview.pending||!!preview.invalidPins||!!preview.duplicateProfiles}
            onClick={()=>void apply()} className="min-h-11 rounded-xl bg-indigo-800 px-4 text-xs font-bold text-white disabled:opacity-50">تأیید و تثبیت نسخه پرونده‌ها</button>
        </div>}
      </div>:replacement?<div className="space-y-3">
        <p className="text-xs leading-6">نسخهٔ فعال: {replacement.version} · نسخهٔ پیشنهادی: {chart.version}. ابتدا نسخهٔ پرونده‌های قدیمی را از پنل چارت فعال تثبیت کن. جایگزینی فقط با بررسی سرور و حفظ نسخهٔ قبلی همهٔ پرونده‌ها انجام می‌شود.</p>
        <button type="button" disabled={busy||!hasCourses} onClick={()=>void replace()} className="min-h-11 rounded-xl bg-indigo-800 px-4 text-xs font-bold text-white disabled:opacity-50">جایگزینی نسخه فعال پس از بررسی</button>
      </div>:null}
    {busy&&<p role="status" className="text-xs">در حال بررسی درخواست…</p>}
    {notice&&<p role="status" className="text-xs leading-6">{notice}</p>}
  </section>;
}
