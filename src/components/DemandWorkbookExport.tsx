import React,{useState} from 'react';
import {Download} from 'lucide-react';
import type {DemandSurvey} from '../types';
import {buildDemandWorkbook,demandWorkbookMime,validDemandWorkbookReport} from '../domain/demand-workbook';
export function DemandWorkbookExport({survey,report,scopeLabel,courseLabel}:{
  survey:DemandSurvey;report:unknown;scopeLabel:string;courseLabel:(id:string)=>{name:string;code:string};
}){
  const [failed,setFailed]=useState(false);
  if(survey.status==='DRAFT')return null;
  const ready=validDemandWorkbookReport(report,survey);
  function download(){
    setFailed(false);
    try{
      const data=buildDemandWorkbook(survey,report,scopeLabel,courseLabel,new Date().toISOString());
      if(!data)throw Error('Invalid aggregate');
      const url=URL.createObjectURL(new Blob([data],{type:demandWorkbookMime}));
      try{
        const link=document.createElement('a');
        link.href=url;link.download='darschin-demand-aggregate.xlsx';
        document.body.append(link);try{link.click();}finally{link.remove();}
      }finally{window.setTimeout(()=>URL.revokeObjectURL(url),30_000);}
    }catch{setFailed(true);}
  }
  return <section aria-label="خروجی اکسل نیازسنجی" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <div className="min-w-0 flex-1"><h4 className="text-sm font-bold">گزارش اکسل نیازسنجی</h4>
      <p className="mt-1 text-xs leading-6 text-slate-500">فایل XLSX شامل مشخصات فرم، آمار دروس، مشارکت پاسخ‌دهندگان، آمار سؤال‌ها و وابستگی دروس است؛ دادهٔ ناموجود مشخص می‌شود و متن پاسخ‌ها و اطلاعات شخصی صادر نمی‌شود.</p>
    </div>
    <button type="button" disabled={!ready} onClick={download} className="flex min-h-11 items-center gap-2 rounded-xl bg-teal-800 px-3 text-xs font-bold text-white disabled:opacity-40">
      <Download className="h-4 w-4"/> دریافت Excel آمار دروس
    </button>
    {(!ready||failed)&&<p role="alert" className="w-full text-xs text-rose-700 dark:text-rose-300">گزارش معتبر برای خروجی در دسترس نیست؛ گزارش فرم را به‌روزرسانی کنید.</p>}
  </section>;
}
