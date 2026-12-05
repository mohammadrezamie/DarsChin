import React from 'react';
import type {DemandSurvey} from '../types';
import type {DemandDependencyReport} from '../domain/demand-dependency';
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function DemandDependencyPanel({survey,dependency,counts,courseName,trackName}:{
  survey:DemandSurvey;dependency?:DemandDependencyReport;
  counts:readonly {courseId:string;count:number;selfReportedFinalSemester:number}[];
  courseName:(id:string)=>string;trackName:(id:string)=>string;
}){
  if(survey.status==='DRAFT')return null;
  const valid=dependency?.status==='ready'&&dependency.curriculumId===survey.curriculumId&&
    dependency.trackId===(survey.trackIds[0]||null)&&dependency.rows.length+dependency.unavailableCourseIds.length===survey.courseIds.length&&
    new Set([...dependency.rows.map(row=>row.courseId),...dependency.unavailableCourseIds]).size===survey.courseIds.length&&
    [...dependency.rows.map(row=>row.courseId),...dependency.unavailableCourseIds].every(id=>survey.courseIds.includes(id));
  const observed=new Map(counts.map(row=>[row.courseId,row]));
  const rows=valid?dependency.rows.map(row=>({...row,observed:observed.get(row.courseId)}))
    .sort((a,b)=>b.downstreamCount-a.downstreamCount||b.longestChain-a.longestChain||
      (b.observed?.count??0)-(a.observed?.count??0)||a.courseId.localeCompare(b.courseId)):[];
  return <section aria-label="تحلیل وابستگی دروس" dir="rtl"
    className="min-w-0 max-w-full space-y-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700 sm:p-4">
    <h4 className="text-sm font-black">تحلیل وابستگی دروس</h4>
    <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">این گزارش اهمیت ساختاری درس را در گراف پیش‌نیازهای چارت نشان می‌دهد، نه تعداد دانشجویانی که حتماً از تحصیل بازمی‌مانند. هم‌نیاز و قواعد مردودی در زنجیره پیش‌نیاز شمرده نمی‌شوند.</p>
    {!valid?<p role="status" className="text-xs text-slate-500">تحلیل معتبر در دسترس نیست؛ چارت، گرایش و ساختار قوانین را بررسی کنید. نبود تحلیل به معنی نبود وابستگی نیست.</p>:<>
      <p className="text-xs font-bold break-words">نسخه چارت: {dependency.version} · {dependency.trackId?trackName(dependency.trackId):'فقط قوانین و دروس مشترک'}</p>
      {dependency.hasChoices&&<p className="text-xs leading-6 text-slate-500">گراف شامل مسیرهای انتخابی «یا» است؛ وابستگی‌ها ممکن‌اند و الزام قطعی نیستند.</p>}
      {!!dependency.unavailableCourseIds.length&&<p className="break-words text-xs leading-6 text-slate-500">دروس اختیاری خارج از گراف مشترک، تحلیل ساختاری نشده‌اند: {dependency.unavailableCourseIds.map(courseName).join('، ')}. برای تحلیل آن‌ها فرم گرایش مشخص لازم است.</p>}
      <p className="text-xs text-slate-500">ترتیب بر اساس بیشترین تعداد دروس وابسته احتمالی، سپس طول زنجیره و تعداد تقاضاست؛ تصمیم نهایی با مدیر گروه است.</p>
      <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border dark:border-slate-700" tabIndex={0} aria-label="جدول اهمیت ساختاری دروس">
        <table className="w-full table-fixed text-right text-xs sm:min-w-[560px] sm:table-auto">
          <thead className="bg-slate-50 dark:bg-slate-800"><tr>{['درس','تقاضا','خوداظهاری ترم آخر','وابستگی مستقیم','کل دروس وابسته احتمالی','طول زنجیره'].map(h=><th key={h} scope="col" className="break-words px-1 py-2 first:w-[24%] sm:p-3 sm:first:w-auto">{h}</th>)}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.courseId} className="border-t dark:border-slate-700">
            <th scope="row" className="break-words px-1 py-2 font-bold sm:p-3">{courseName(row.courseId)}
              {!!row.downstreamIds.length&&<details className="mt-1 text-xs font-normal">
                <summary className="min-h-8 cursor-pointer">مشاهده درس‌های وابسته</summary>
                <span className="block break-words">{row.downstreamIds.map(courseName).join('، ')}</span>
              </details>}
            </th>
            {[row.observed?.count,row.observed?.selfReportedFinalSemester,row.directDependents,row.downstreamCount,row.longestChain].map((n,i)=><td key={i} className="break-words px-1 py-2 tabular-nums sm:p-3">{n===undefined?'—':fa(n)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
