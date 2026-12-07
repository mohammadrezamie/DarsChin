import React from 'react';
import type {DemandSurvey} from '../types';
import {validComparisonReport} from '../domain/demand-comparison';
import {scenarioInteger,demandCapacityScenario} from '../domain/demand-capacity';
const fa=(n:number)=>n.toLocaleString('fa-IR');
export type CapacityScenarioInputs={
  capacityRaw:string;uptakeRaw:string;overrideRaw:ReadonlyMap<string,string>;overridesOpen:boolean;
};
export const emptyCapacityScenario:CapacityScenarioInputs={
  capacityRaw:'',uptakeRaw:'',overrideRaw:new Map(),overridesOpen:false,
};
export function DemandCapacityPlanner({survey,report,courseName,inputs,updateInputs}:{
  survey:DemandSurvey;report:unknown;courseName:(id:string)=>string;
  inputs:CapacityScenarioInputs;updateInputs:(update:(previous:CapacityScenarioInputs)=>CapacityScenarioInputs)=>void;
}){
  const {capacityRaw,uptakeRaw,overrideRaw,overridesOpen}=inputs;
  if(survey.status==='DRAFT')return null;
  const capacity=scenarioInteger(capacityRaw,1,1000),uptake=scenarioInteger(uptakeRaw,0,100);
  const reportValid=validComparisonReport(report,survey);
  const overrides=new Map<string,number>();
  let invalidOverride=false;
  for(const [id,raw] of overrideRaw){
    const value=scenarioInteger(raw,1,1000);
    if(value===null||!survey.courseIds.includes(id))invalidOverride=true;
    else overrides.set(id,value);
  }
  const plan=reportValid&&capacity!==null&&uptake!==null&&!invalidOverride?
    demandCapacityScenario(report,capacity,uptake,overrides):null;
  const invalid=!!capacityRaw&&capacity===null||!!uptakeRaw&&uptake===null||invalidOverride;
  function changeOverride(id:string,raw:string){
    updateInputs(previous=>{
      const next=new Map(previous.overrideRaw);
      if(raw.trim()==='')next.delete(id);else next.set(id,raw);
      return {...previous,overrideRaw:next};
    });
  }
  return <section aria-label="برنامه‌ریزی ظرفیت گروه‌های درسی" dir="rtl"
    className="min-w-0 space-y-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700 sm:p-4">
    <h4 className="text-sm font-black">برنامه‌ریزی ظرفیت گروه‌های درسی</h4>
    <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">سناریوی محاسباتی بر پایه تقاضای ثبت‌شده همین فرم. ظرفیت پایه گروه‌ها و درصد تبدیل تقاضا به ثبت‌نام را وارد کنید؛ در صورت نیاز ظرفیت هر درس را جداگانه تغییر دهید. این اعداد موقت هستند و در اطلاعات آموزشی یا برنامه ارائه دروس ذخیره نمی‌شوند.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-bold">ظرفیت هر گروه
        <input type="text" inputMode="numeric" value={capacityRaw} onChange={e=>{const capacityRaw=e.currentTarget.value;updateInputs(previous=>({...previous,capacityRaw}));}}
          aria-invalid={!!capacityRaw&&capacity===null} placeholder="مثلاً ۳۰"
          className="darschin-field mt-1 min-h-11 w-full"/>
      </label>
      <label className="text-xs font-bold">درصد تبدیل تقاضا به ثبت‌نام
        <input type="text" inputMode="numeric" value={uptakeRaw} onChange={e=>{const uptakeRaw=e.currentTarget.value;updateInputs(previous=>({...previous,uptakeRaw}));}}
          aria-invalid={!!uptakeRaw&&uptake===null} placeholder="مثلاً ۸۰"
          className="darschin-field mt-1 min-h-11 w-full"/>
      </label>
    </div>
    {reportValid&&<details open={overridesOpen} onToggle={event=>{const overridesOpen=event.currentTarget.open;updateInputs(previous=>({...previous,overridesOpen}));}} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <summary className="min-h-11 cursor-pointer text-sm font-bold leading-10">ظرفیت اختصاصی درس‌ها ({fa(overrideRaw.size)})</summary>
      <p className="mb-3 text-xs leading-6 text-slate-500">فیلد خالی از ظرفیت پایه استفاده می‌کند. ظرفیت اختصاصی برای گروه‌های همان درس اعمال می‌شود.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {report.byCourse.map(row=>{
          const raw=overrideRaw.get(row.courseId)||'';
          return <label key={row.courseId} className="min-w-0 text-xs font-bold">
            <span className="break-words">{courseName(row.courseId)}</span>
            <input type="text" inputMode="numeric" value={raw}
              aria-label={'ظرفیت اختصاصی '+courseName(row.courseId)+' ('+row.courseId+')'}
              aria-invalid={!!raw&&scenarioInteger(raw,1,1000)===null}
              placeholder={capacity===null?'ظرفیت پایه':fa(capacity)}
              onChange={e=>changeOverride(row.courseId,e.target.value)}
              className="darschin-field mt-1 min-h-11 w-full"/>
          </label>;
        })}
      </div>
      <button type="button" onClick={()=>updateInputs(previous=>({...previous,overrideRaw:new Map()}))} disabled={!overrideRaw.size}
        className="mt-3 min-h-11 rounded-xl border px-3 text-xs font-bold disabled:opacity-40">حذف ظرفیت‌های اختصاصی</button>
    </details>}
    <button type="button" onClick={()=>updateInputs(previous=>({...emptyCapacityScenario,overridesOpen:previous.overridesOpen}))}
      className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-bold dark:border-slate-600">پاک کردن سناریو</button>
    {invalid&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">ظرفیت باید عدد صحیح ۱ تا ۱۰۰۰ و درصد عدد صحیح صفر تا ۱۰۰ باشد.</p>}
    {!invalid&&!plan&&<p className="text-xs text-slate-500">برای محاسبه، هر دو فرض را وارد کنید و از اعتبار گزارش اطمینان حاصل کنید.</p>}
    {plan&&<>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        {([['تقاضای تبدیل‌شده',plan.totals.expected],['تعداد گروه پیشنهادی',plan.totals.groups],['ظرفیت کل پیشنهادی',plan.totals.seats],['صندلی خالی احتمالی',plan.totals.spare]] as const).map(([label,n])=>
          <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs">{label}</p><strong className="text-xl tabular-nums">{fa(n)}</strong></div>)}
      </div>
      <p className="text-xs leading-6 text-slate-500">جمع‌ها تعداد درخواست درس و صندلی هستند، نه تعداد دانشجوی یکتا. تقاضای تبدیل‌شده رو به بالا گرد می‌شود. دروس زیر حدنصاب نیز در سناریو محاسبه می‌شوند؛ حدنصاب فقط هشدار مدیریتی است.</p>
      <div className="max-w-full overflow-x-auto rounded-xl border dark:border-slate-700" tabIndex={0} aria-label="جدول سناریوی ظرفیت">
        <table className="w-full min-w-[560px] text-right text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800"><tr>{['درس','تقاضا','تقاضای تبدیل‌شده','گروه','صندلی','صندلی خالی','ظرفیت هر گروه','حدنصاب تقاضا'].map(h=><th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead>
          <tbody>{plan.rows.map(row=><tr key={row.courseId} className="border-t dark:border-slate-700">
            <th scope="row" className="p-3 font-bold">{courseName(row.courseId)}</th>
            {[row.count,row.expected,row.groups,row.seats,row.spare].map((n,i)=><td key={i} className="p-3 tabular-nums">{fa(n)}</td>)}
            <td className="p-3 tabular-nums">{fa(row.groupCapacity)}{overrides.has(row.courseId)&&<span className="block text-[10px] text-slate-500">اختصاصی</span>}</td>
            <td className="p-3">{row.thresholdMet===null?'تعریف نشده':row.thresholdMet?'رسیده':'کمتر از حدنصاب'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">این ابزار پیش‌بینی قطعی ثبت‌نام یا مجوز تشکیل کلاس نیست. ظرفیت واقعی هر درس، آزمایشگاه، استاد، فضای آموزشی و مقررات باید جداگانه بررسی شوند.</p>
  </section>;
}
