import React,{useEffect,useRef,useState} from 'react';
import {apiRequest} from '../utils/api';
import {ROSTER_PAGE_SIZE,type RosterFilter,type RosterPage} from '../domain/demand-roster';
type Option={id:string;name:string};
type Props={surveyId:string;cohorts:Option[];tracks:Option[];courses:Option[];courseShortcut?:{id:string;revision:number}};
const field='darschin-field mt-1 min-h-11 w-full';
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function DemandStudentRoster({surveyId,cohorts,tracks,courses,courseShortcut}:Props){
  const [filter,setFilter]=useState<RosterFilter>({});
  const [data,setData]=useState<RosterPage|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
  const load=async(f:RosterFilter,page=1)=>{
    pending.current?.abort();
    const c=new AbortController();pending.current=c;
    setData(null);setError('');setLoading(true);
    try{
      const r=await apiRequest<RosterPage>('/api/demand/surveys/'+encodeURIComponent(surveyId)+'/roster',{method:'POST',body:JSON.stringify({...f,page}),signal:c.signal});
      if(c.signal.aborted||pending.current!==c)return;
      if(!r.success||r.data?.surveyId!==surveyId){setError(r.error||'گزارش دریافت نشد.');return;}
      setData(r.data);
    }catch{if(!c.signal.aborted&&pending.current===c)setError('گزارش دریافت نشد.');}
    finally{if(!c.signal.aborted&&pending.current===c)setLoading(false);}
  };
  const exportCsv=async()=>{
    pending.current?.abort();const c=new AbortController();pending.current=c;
    setLoading(true);setError('');setData(null);
    try{
      const r=await apiRequest<{surveyId:string;csv:string}>('/api/demand/surveys/'+encodeURIComponent(surveyId)+'/roster.csv',
        {method:'POST',body:JSON.stringify(filter),signal:c.signal});
      if(c.signal.aborted||pending.current!==c)return;
      if(!r.success||r.data?.surveyId!==surveyId||typeof r.data.csv!=='string'){setError(r.error||'فایل گزارش دریافت نشد.');return;}
      const url=URL.createObjectURL(new Blob([r.data.csv],{type:'text/csv;charset=utf-8'}));
      try{const a=document.createElement('a');a.href=url;a.download='darschin-filtered-demand.csv';document.body.appendChild(a);a.click();a.remove();}
      finally{window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
    }catch{if(!c.signal.aborted&&pending.current===c)setError('فایل گزارش دریافت نشد.');}
    finally{if(!c.signal.aborted&&pending.current===c)setLoading(false);}
  };
  useEffect(()=>{
    if(!courseShortcut)return;
    const next={course:courseShortcut.id};
    setFilter(next);void load(next);
  },[courseShortcut]);
  const change=(key:keyof RosterFilter,value:string)=>{
    pending.current?.abort();pending.current=null;setLoading(false);setData(null);setError('');
    setFilter(old=>({...old,[key]:value||undefined}));
  };
  const select=(label:string,key:'cohort'|'track'|'course'|'graduation',items:Option[])=>
    <label className="text-xs font-bold">{label}<select className={field} value={filter[key]||''} onChange={e=>change(key,e.target.value)}>
      <option value="">همه</option>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
    </select></label>;
  return <section id="demand-student-roster" aria-label="فهرست تفصیلی دانشجویان" dir="rtl" className="space-y-3 rounded-xl border p-4 dark:border-slate-700">
    <h4 className="text-sm font-black">دانشجویان و دروس درخواستی</h4>
    <p className="text-xs leading-6 text-slate-500">محرمانه؛ فقط پاسخ‌های ثبت‌شده همین فرم، بر اساس مشخصات زمان ثبت پاسخ.</p>
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();void load(filter);}}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-bold">نام یا شماره دانشجویی<input type="search" maxLength={120} className={field} value={filter.query||''} onChange={e=>change('query',e.target.value)}/></label>
        {select('سال ورودی','cohort',cohorts)}
        {select('گرایش رسمی','track',[{id:'__unassigned__',name:'انتخاب نشده / نامشخص'},...tracks])}
        {select('درس درخواستی','course',courses)}
        {select('ترم آخر (خوداظهاری)','graduation',[{id:'YES',name:'بله'},{id:'NO',name:'خیر'},{id:'UNKNOWN',name:'نامشخص'}])}
      </div>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={loading} className="min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-bold text-white disabled:opacity-50">مشاهده دانشجویان</button>
      <button type="button" className="min-h-11 rounded-xl border px-4 text-sm" onClick={()=>{setFilter({});void load({});}}>پاک کردن فیلترها</button><button type="button" disabled={loading} className="min-h-11 rounded-xl border px-4 text-sm disabled:opacity-40" onClick={()=>void exportCsv()}>دریافت CSV همه نتایج فیلترشده</button></div>
    </form>
    {loading&&<p role="status">در حال دریافت فهرست…</p>}
    {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    {data&&<>
      <p role="status" className="text-sm font-bold">{fa(data.total)} دانشجو</p>
      {!!data.groups.length&&<div className="space-y-2" aria-label="تفکیک ورودی و گرایش">
        <h5 className="text-sm font-bold">تفکیک ورودی و گرایش (تمام نتایج فیلترشده)</h5>
        {[...new Set(data.groups.map(g=>g.cohortId))].map(id=>{
          const groups=data.groups.filter(g=>g.cohortId===id);
          const apply=(track?:string)=>{const next={...filter,cohort:id,track};setFilter(next);void load(next);};
          return <div key={id} className="rounded-xl border p-3 dark:border-slate-700">
            <button type="button" className="min-h-11 font-bold" onClick={()=>apply(filter.track)}>ورودی {groups[0].cohort} · {fa(groups.reduce((sum,g)=>sum+g.count,0))} نفر</button>
            <div className="flex flex-wrap gap-2">{groups.map(g=><button type="button" key={g.trackId||'unassigned'} className="min-h-11 rounded-lg border px-3 text-xs" onClick={()=>apply(g.trackId||'__unassigned__')}>{g.track||'بدون گرایش'} · {fa(g.count)} نفر</button>)}</div>
          </div>;
        })}
      </div>}
      {!data.rows.length&&<p>پاسخی با این فیلترها وجود ندارد.</p>}
      {data.rows.map(r=><details key={r.id} className="rounded-xl border p-3 dark:border-slate-700">
        <summary className="cursor-pointer break-words text-sm font-bold">{r.name} · <bdi>{r.studentNumber}</bdi> · ورودی {r.cohort} · {r.track||'گرایش انتخاب نشده'} · {fa(r.courses.length)} درس</summary>
        <div className="mt-3 space-y-2 text-sm"><p>{r.major} · {r.degree}</p><p>ترم آخر (خوداظهاری): {r.graduation==='YES'?'بله':r.graduation==='NO'?'خیر':'نامشخص'}</p>
          <p>آخرین ویرایش: {new Date(r.updatedAt).toLocaleString('fa-IR')}</p>
          {r.courses.length?<ul className="list-disc ps-5">{r.courses.map(c=><li key={c.id}>{c.name} · <bdi>{c.code}</bdi></li>)}</ul>:<p>پاسخ ثبت شده، بدون درس درخواستی.</p>}
        </div></details>)}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <button type="button" disabled={data.page<=1} className="min-h-11 rounded-xl border px-3 disabled:opacity-40" onClick={()=>void load(filter,data.page-1)}>قبلی</button>
        <span>صفحه {fa(data.page)} از {fa(Math.max(1,Math.ceil(data.total/ROSTER_PAGE_SIZE)))}</span>
        <button type="button" disabled={data.page*ROSTER_PAGE_SIZE>=data.total} className="min-h-11 rounded-xl border px-3 disabled:opacity-40" onClick={()=>void load(filter,data.page+1)}>بعدی</button>
      </div>
    </>}
  </section>;
}
