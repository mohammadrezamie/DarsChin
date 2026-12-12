import React from 'react';
import {BookOpen,Layers,Target,ArrowDownLeft} from 'lucide-react';

type Props={count:number;units:number|null;limit:number|null;delta:number|null;onReview:()=>void;canReview:boolean};
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function StudentCourseCreditOverview({count,units,limit,delta,onReview,canReview}:Props){
 const comparable=units!==null&&limit!==null&&limit>0;
 const excess=delta!==null&&delta<0;
 return <section aria-label="خلاصه انتخاب درس" className="dc-course-credit-overview">
  <div className="grid min-w-0 grid-cols-3 gap-2">
   {[{label:'درس منتخب',value:fa(count),icon:BookOpen,tone:'blue'},{label:'واحد پیشنهادی',value:units===null?'—':fa(units),icon:Layers,tone:'violet'},{label:'سقف این ترم',value:limit===null?'—':fa(limit),icon:Target,tone:'aqua'}].map(item=><div key={item.label} className="dc-course-metric min-w-0 rounded-xl p-2.5 sm:p-3" data-tone={item.tone}>
    <item.icon aria-hidden="true" size={17} className="mb-1.5"/>
    <strong className="block text-lg font-extrabold tabular-nums sm:text-2xl">{item.value}</strong>
    <span className="block text-[11px] leading-5">{item.label}</span>
   </div>)}
  </div>
  {comparable&&<div className="mt-3"><progress className="dc-course-credit-meter w-full" aria-label="نسبت واحدهای پیشنهادی به سقف این ترم" max={limit!} value={Math.min(units!,limit!)} data-over={excess?'true':'false'}/></div>}
  {delta!==null?<p role="status" className={'mt-1 text-xs leading-6 '+(excess?'text-amber-900 dark:text-amber-200':'text-slate-600 dark:text-slate-300')}>
   {excess?fa(Math.abs(delta))+' واحد بیشتر از سقف فعلی در فهرست بررسی داری.':fa(delta)+' واحد فاصله تا سقف فعلی در فهرست بررسی.'}
   {' این مقایسه فقط برای درس‌های پیشنهادی است؛ مجوز اخذ یا برنامه ثبت‌شده نیست.'}
  </p>:<p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">تا دریافت اطلاعات کامل چارت و سقف واحد، مقایسه عددی امکان‌پذیر نیست.</p>}
  {canReview&&<button type="button" onClick={onReview} className="dc-secondary-action mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-bold">مشاهده درس‌های منتخب <ArrowDownLeft aria-hidden="true" size={16}/></button>}
 </section>;
}
