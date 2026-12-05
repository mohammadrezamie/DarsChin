import React,{useEffect,useRef,useState} from 'react';
import type { Curriculum,StudentAcademicProfile } from '../types';
import { sameCurriculumScope,type CurriculumScope } from '../domain/student-curriculum';
import { apiRequest } from '../utils/api';

type Reason='INITIAL_SCOPE_ERROR'|'VERIFIED_AFFILIATION_CORRECTION';
type From=CurriculumScope&{curriculumId:string|null};
type To=CurriculumScope&{curriculumId:string;version:string};
export interface CorrectionPreview {
  from:From;to:To;blockers:{courseAttempts:number;plans:number;demandResponses:number;studentNumber:boolean};
  allowed:boolean;plan:string;clearsTrackAndPolicy:true;
}
export function correctionTargets(profile:StudentAcademicProfile,charts:readonly Curriculum[]){
  return charts.filter(chart=>chart.status==='active'&&!sameCurriculumScope(profile,chart)&&
    charts.filter(other=>other.status==='active'&&sameCurriculumScope(chart,other)).length===1);
}
export function validCorrectionPreview(value:unknown,profile:StudentAcademicProfile,target:Curriculum):value is CorrectionPreview{
  if(!value||typeof value!=='object')return false;
  const p=value as CorrectionPreview;
  if(!p.from||!p.to||!p.blockers||!sameCurriculumScope(p.from,profile)||p.from.curriculumId!==(profile.curriculumId??null)||
    !sameCurriculumScope(p.to,target)||p.to.curriculumId!==target.id||p.to.version!==target.version||
    ![p.blockers.courseAttempts,p.blockers.plans,p.blockers.demandResponses].every(n=>Number.isSafeInteger(n)&&n>=0)||
    typeof p.blockers.studentNumber!=='boolean'||p.clearsTrackAndPolicy!==true||
    typeof p.plan!=='string'||!/^[a-f0-9]{64}$/.test(p.plan))return false;
  return p.allowed===(!p.blockers.courseAttempts&&!p.blockers.plans&&!p.blockers.demandResponses&&!p.blockers.studentNumber);
}
type MetaRow={id:string;name?:string;year?:number};
type Meta={universities:MetaRow[];campuses:MetaRow[];degreeLevels:MetaRow[];majors:MetaRow[];entryYears:MetaRow[]};
const label=(rows:MetaRow[]|undefined,id:string)=>{const row=rows?.find(item=>item.id===id);return row?.name??(row?.year!==undefined?String(row.year):id);};
const emptyMeta:Meta={universities:[],campuses:[],degreeLevels:[],majors:[],entryYears:[]};

export function StudentScopeCorrectionPanel({profile,studentName,onClose,onCorrected,demo=false}:{
  profile:StudentAcademicProfile;studentName:string;onClose:()=>void;onCorrected:()=>void;demo?:boolean;
}){
  const [charts,setCharts]=useState<Curriculum[]>([]);
  const [meta,setMeta]=useState<Meta>(emptyMeta);
  const [targetId,setTargetId]=useState('');
  const [reason,setReason]=useState<Reason>('INITIAL_SCOPE_ERROR');
  const [preview,setPreview]=useState<CorrectionPreview|null>(null);
  const [loading,setLoading]=useState(!demo);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [loadError,setLoadError]=useState(false);
  const pending=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    if(demo)return()=>{mounted.current=false;};
    let active=true;
    const controller=new AbortController();
    void Promise.all([
      apiRequest<Curriculum[]>('/api/curriculum',{signal:controller.signal}),
      apiRequest<Meta>('/api/academic/all-meta',{signal:controller.signal}),
    ]).then(([c,m])=>{
      if(!active)return;
      if(c.success&&Array.isArray(c.data)&&m.success&&m.data&&
        ['universities','campuses','degreeLevels','majors','entryYears'].every(key=>Array.isArray(m.data?.[key as keyof Meta]))){
        setCharts(c.data);setMeta(m.data);
      }else{setLoadError(true);setNotice('فهرست معتبر چارت‌ها دریافت نشد؛ پنل را دوباره باز کنید.');}
    }).catch(()=>{if(active){setLoadError(true);setNotice('دریافت اطلاعات ممکن نشد.');}})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;mounted.current=false;controller.abort();};
  },[demo]);
  const targets=correctionTargets(profile,charts);
  const target=targets.find(chart=>chart.id===targetId);
  const endpoint='/api/admin/students/'+encodeURIComponent(profile.userId)+'/scope-correction';
  const begin=()=>{if(pending.current||demo||loadError||loading||!target)return false;pending.current=true;setBusy(true);setNotice('');return true;};
  const finish=()=>{pending.current=false;if(mounted.current)setBusy(false);};
  const inspect=async()=>{
    if(!target||!begin())return;
    setPreview(null);
    try{
      const answer=await apiRequest<CorrectionPreview>(endpoint,{method:'POST',body:JSON.stringify({mode:'preview',targetCurriculumId:target.id,reason})});
      if(!mounted.current)return;
      if(answer.success&&validCorrectionPreview(answer.data,profile,target))setPreview(answer.data);
      else setNotice(answer.error||'پیش‌نمایش معتبر دریافت نشد؛ اطلاعات پرونده را تازه کنید.');
    }catch{if(mounted.current)setNotice('دریافت پیش‌نمایش ممکن نشد.');}finally{finish();}
  };
  const apply=async()=>{
    if(!target||!preview||!preview.allowed||!validCorrectionPreview(preview,profile,target)||pending.current)return;
    if(!window.confirm('اصلاح اطلاعات اولیه پرونده تأیید شود؟ گرایش، معدل قبلی و مجوز ویژه ترم آخر پاک می‌شوند؛ این عملیات انتقال تحصیلی نیست.'))return;
    if(!begin())return;
    const expectedPlan=preview.plan;
    setPreview(null);
    try{
      const answer=await apiRequest<{corrected:boolean;from:From;to:To}>(endpoint,{method:'POST',
        body:JSON.stringify({mode:'apply',targetCurriculumId:target.id,reason,expectedPlan})});
      if(!mounted.current)return;
      if(answer.success&&answer.data?.corrected===true&&answer.data.to?.curriculumId===target.id&&
        sameCurriculumScope(answer.data.to,target)&&answer.data.to.version===target.version){
        onCorrected();
      }else setNotice((answer.error||'نتیجهٔ اصلاح تأیید نشد.')+' پیش از تلاش دوباره وضعیت پرونده را تازه کنید.');
    }catch{if(mounted.current)setNotice('نتیجهٔ ذخیره مشخص نیست؛ وضعیت پرونده را تازه کنید.');}finally{finish();}
  };
  const fields=(row:CurriculumScope)=>[
    ['دانشگاه',label(meta.universities,row.universityId)],['واحد',label(meta.campuses,row.campusId)],
    ['مقطع',label(meta.degreeLevels,row.degreeLevelId)],['رشته',label(meta.majors,row.majorId)],
    ['سال ورود',label(meta.entryYears,row.entryYearId)],
  ];
  return <section aria-label="اصلاح کنترل‌شده پرونده" dir="rtl" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold">اصلاح اطلاعات اولیهٔ پرونده: {studentName}</h3>
      <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700">بستن</button>
    </div>
    <p className="text-xs leading-7">فقط برای اصلاح اطلاعات اشتباه اولیه، بدون سابقهٔ درسی، برنامه، پاسخ نیازسنجی یا شمارهٔ دانشجویی ثبت‌شده. این مسیر برای انتقال تحصیلی یا تغییر نسخه در همان محدوده نیست.</p>
    {demo?<p role="status" className="text-xs">اصلاح پرونده در دمو انجام نمی‌شود؛ به سرور واقعی نیاز دارد.</p>:<>
      {loading&&<p role="status" className="text-xs">در حال دریافت فهرست چارت‌ها…</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold">چارت فعال مقصد
          <select className="darschin-field mt-1 min-h-11 w-full" value={targetId} disabled={loading||loadError||busy}
            onChange={event=>{setTargetId(event.target.value);setPreview(null);setNotice('');}}>
            <option value="">انتخاب چارت مقصد</option>
            {targets.map(chart=><option key={chart.id} value={chart.id}>{chart.name} · {chart.version} · {label(meta.campuses,chart.campusId)} · {label(meta.entryYears,chart.entryYearId)}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold">دلیل اصلاح
          <select className="darschin-field mt-1 min-h-11 w-full" disabled={busy} value={reason}
            onChange={event=>{setReason(event.target.value as Reason);setPreview(null);setNotice('');}}>
            <option value="INITIAL_SCOPE_ERROR">خطای ثبت اطلاعات اولیه</option>
            <option value="VERIFIED_AFFILIATION_CORRECTION">اصلاح مشخصات پس از بررسی مدارک</option>
          </select>
        </label>
      </div>
      <button type="button" disabled={!target||busy||loading||loadError} onClick={()=>void inspect()} className="min-h-11 rounded-xl border border-slate-300 px-4 text-xs font-bold disabled:opacity-50 dark:border-slate-700">دریافت پیش‌نمایش اصلاح</button>
      {preview&&<div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <div className="grid gap-3 sm:grid-cols-2">
          {([['محدوده فعلی',preview.from],['محدوده مقصد',preview.to]] as const).map(([title,row])=><div key={title}>
            <h4 className="mb-2 text-xs font-bold">{title}</h4>
            <dl className="space-y-1 text-xs">{fields(row).map(([key,value])=><div key={key} className="flex flex-wrap justify-between gap-2"><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
          </div>)}
        </div>
        <p className="text-xs">نسخه مقصد: {preview.to.version}</p>
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">
          {([['سوابق درسی',preview.blockers.courseAttempts],['برنامه‌ها',preview.blockers.plans],['پاسخ نیازسنجی',preview.blockers.demandResponses],['شماره دانشجویی',preview.blockers.studentNumber?'ثبت شده':'ثبت نشده']] as const).map(([key,value])=><div key={key}><dt>{key}</dt><dd className="mt-1 font-bold">{value}</dd></div>)}
        </dl>
        <p role="status" className="text-xs leading-6">{preview.allowed?'مانع ثبت‌شده‌ای یافت نشد؛ گرایش، معدل قبلی و مجوز ویژه ترم آخر پاک می‌شوند.':'پرونده دارای سابقه است؛ اصلاح مستقیم مجاز نیست.'}</p>
        <button type="button" disabled={!preview.allowed||busy} onClick={()=>void apply()} className="min-h-11 rounded-xl bg-indigo-800 px-4 text-xs font-bold text-white disabled:opacity-50">تأیید نهایی اصلاح پرونده</button>
      </div>}
      {busy&&<p role="status" className="text-xs">در حال بررسی درخواست…</p>}
    </>}
    {notice&&<p role="alert" className="text-xs leading-6">{notice}</p>}
  </section>;
}
