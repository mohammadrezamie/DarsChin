import React,{useEffect,useId,useState} from 'react';
import type {DemandSurvey} from '../types';
import {apiRequest} from '../utils/api';
import {comparisonCandidates,validComparisonReport,compareDemandReports,type ComparisonReport} from '../domain/demand-comparison';

const fa=(n:number)=>n.toLocaleString('fa-IR',{maximumFractionDigits:1});
const display=(n:number|null)=>n===null?'—':fa(n);
export function DemandComparison({survey,surveys,report,selected,onSelect,courseName,surveyLabel}:{
  survey:DemandSurvey;surveys:readonly DemandSurvey[];report:unknown;
  selected:string;onSelect:(id:string)=>void;
  courseName:(id:string)=>string;surveyLabel:(survey:DemandSurvey)=>string;
}){
  const candidates=comparisonCandidates(survey,surveys);
  const baselineId=useId();
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState<{key:string;report:ComparisonReport|null;error:boolean}|null>(null);
  const target=candidates.find(s=>s.id===selected);
  const targetKey=target?JSON.stringify([target.id,target.updatedAt,target.status,target.courseIds,target.recommendedMinimumByCourse,revision]):'';
  useEffect(()=>{
    if(!target||!targetKey)return;
    const controller=new AbortController();
    let active=true;
    const load=async()=>{
      try{
        const res=await apiRequest<ComparisonReport>('/api/demand/surveys/'+encodeURIComponent(target.id)+'/report',{signal:controller.signal});
        if(active){
          const verified=res.success&&validComparisonReport(res.data,target)?res.data:null;
          setResult({key:targetKey,report:verified,error:!verified});
        }
      }catch{if(active)setResult({key:targetKey,report:null,error:true});}
    };
    void load();
    return ()=>{active=false;controller.abort();};
  },[targetKey]);
  if(survey.status==='DRAFT')return null;
  const settled=result?.key===targetKey?result:null;
  const pending=!!target&&!settled;
  const baseline=settled?.report??null;
  const error=settled?.error;
  const refreshBaseline=()=>{
    if(!target||pending)return;
    setResult(null);
    setRevision(n=>n+1);
  };
  const valid=validComparisonReport(report,survey);
  const rows=valid&&baseline?compareDemandReports(report,baseline):[];
  return <section aria-label="مقایسه نیازسنجی‌ها" dir="rtl" className="min-w-0 space-y-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700 sm:p-4">
    <h4 className="text-sm font-black">مقایسه نیازسنجی‌ها</h4>
    <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">مقایسه مستقل فرم‌های منتشرشده همین رشته، واحد و مقطع. درصد تقاضا نسبت به پاسخ‌دهندگان همان فرم است، نه کل دانشجویان واجد شرایط. پاسخ‌دهندگان مشترک جمع نمی‌شوند. برای تازه‌سازی هر دو گزارش، ابتدا گزارش فرم جاری را به‌روزرسانی کنید.</p>
    {!candidates.length?<p className="text-xs text-slate-500">فرم منتشرشده دیگری برای مقایسه در این حوزه وجود ندارد.</p>:<>
      <div>
        <label htmlFor={baselineId} className="block text-xs font-bold">فرم مبنای مقایسه</label>
        {/* Bound native option text painting in RTL WebKit without truncating the actual options. */}
        <div className="mt-1 w-full min-w-0 overflow-hidden rounded-xl focus-within:ring-2 focus-within:ring-teal-600"
          data-testid="demand-baseline-picker">
          <select id={baselineId} value={target?.id||''} onChange={e=>{setResult(null);onSelect(e.target.value);}}
            className="darschin-field min-h-11 w-full min-w-0 truncate">
            <option value="">انتخاب نیازسنجی دیگر</option>
            {candidates.map(s=><option key={s.id} value={s.id}>{surveyLabel(s)}</option>)}
          </select>
        </div>
      </div>
      {target&&<button type="button" onClick={refreshBaseline} disabled={pending}
        className="min-h-11 rounded-xl border px-3 text-xs font-bold disabled:opacity-50">به‌روزرسانی گزارش مبنا</button>}
      {pending&&<p role="status" className="text-xs">در حال دریافت گزارش فرم مبنا…</p>}
      {error&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">گزارش مبنا معتبر یا در دسترس نیست؛ دوباره تلاش کنید.</p>}
      {target&&!valid&&<p role="alert" className="text-xs">گزارش فرم جاری معتبر نیست؛ ابتدا آن را به‌روزرسانی کنید.</p>}
      {valid&&baseline&&<>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-teal-50 p-3 dark:bg-teal-950"><p className="break-words text-xs font-bold">{surveyLabel(survey)}</p><strong className="text-lg">{fa(report.participantCount)}</strong> <span className="text-xs">پاسخ‌دهنده · فرم جاری</span></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="break-words text-xs font-bold">{surveyLabel(target!)}</p><strong className="text-lg">{fa(baseline.participantCount)}</strong> <span className="text-xs">پاسخ‌دهنده · فرم مبنا</span></div>
        </div>
        <p className="text-xs leading-6 text-slate-500">خط تیره یعنی درس در آن فرم وجود ندارد یا تعداد پاسخ‌دهندگان صفر است. اختلاف بر حسب واحد درصد است؛ این مقایسه روند قطعی یا پیش‌بینی تشکیل کلاس نیست.</p>
        <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border dark:border-slate-700" tabIndex={0} aria-label="جدول مقایسه تقاضای دروس">
          <table className="w-full table-fixed text-right text-xs sm:min-w-[520px] sm:table-auto">
            <thead className="bg-slate-50 dark:bg-slate-800"><tr>{['درس','تقاضای جاری','تقاضای مبنا','درصد جاری','درصد مبنا','اختلاف (واحد درصد)'].map(h=><th key={h} scope="col" className="break-words px-1 py-2 first:w-[24%] sm:p-3 sm:first:w-auto">{h}</th>)}</tr></thead>
            <tbody>{rows.map(row=><tr key={row.courseId} className="border-t dark:border-slate-700">
              <th scope="row" className="break-words px-1 py-2 font-bold sm:p-3">{courseName(row.courseId)}</th>
              {[row.currentCount,row.baselineCount,row.currentShare,row.baselineShare,row.differencePoints].map((n,i)=><td key={i} className="break-words px-1 py-2 tabular-nums sm:p-3">{display(n)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </>}
  </section>;
}
