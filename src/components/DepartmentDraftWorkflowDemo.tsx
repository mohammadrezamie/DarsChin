import React,{useId,useState} from 'react';
import {ClipboardCheck,History} from 'lucide-react';
import {applyDepartmentDraftCommand,createDepartmentDraft,currentDraftVersion,type DraftAction,type DraftSnapshot,type DraftVersion,type DraftRejection,type PlannerActor} from '../domain/department-draft-workflow';
import {demoScope,demoDepartmentCourses,demoSections,demoTeachingResources} from '../demo/department-planner-fixture';
import {reviewDepartmentDraft} from '../domain/department-offering-planner';
import {buildDepartmentDraftExport} from '../domain/department-draft-export';

const now=Date.UTC(2026,0,1);
const grant=(actions:DraftAction[])=>({scope:demoScope,actions,expiresAt:now+86400000,revoked:false});
const manager:PlannerActor={id:'fixture-manager',grants:[grant(['save','submit'])]};
const education:PlannerActor={id:'fixture-education',grants:[grant(['return','approve'])]};
const states={draft:'پیش‌نویس',submitted:'در انتظار بررسی',returned:'برگشت برای اصلاح',approved:'تأیید آزمایشی'};
const errors:Record<DraftRejection,string>={'forbidden':'مجوز نمونه کافی نیست','stale-revision':'نسخه تغییر کرده است؛ دوباره بررسی کنید','invalid-transition':'این عملیات در وضعیت فعلی مجاز نیست','invalid-snapshot':'اطلاعات برنامه ناقص یا منابع نامعتبر است','invalid-note':'دلیل برگشت لازم است (حداکثر ۵۰۰ نویسه)','version-limit':'سقف نسخه‌های آزمایشی رسیده است'};
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function DepartmentDraftWorkflowDemo({snapshot}:{snapshot:DraftSnapshot}){
 const [state,setState]=useState(()=>createDepartmentDraft(demoScope,{sections:demoSections,resources:demoTeachingResources}));
 const [note,setNote]=useState('');
 const [message,setMessage]=useState('');
 const [pastRevision,setPastRevision]=useState('');
 const pastSelectId=useId();
 const current=currentDraftVersion(state);
 const dirty=JSON.stringify(current.snapshot)!==JSON.stringify(snapshot);
 const currentReview=reviewDepartmentDraft(demoScope,demoDepartmentCourses,current.snapshot.resources,current.snapshot.sections);
 const editable=current.status==='draft'||current.status==='returned';
 // Submitted or approved versions remain immutable and useful even if the
 // manager is experimenting in the separate local editor.
 const canDownload=current.revision>0&&currentReview.readyForReview&&(!dirty||!editable);
 const historicalReviewVersions=state.versions.slice(0,-1).reverse().filter(v=>v.status==='submitted'||v.status==='approved');
 const selectedPast=historicalReviewVersions.find(v=>String(v.revision)===pastRevision);
 const download=(kind:'csv'|'html',version:DraftVersion)=>{
  const output=buildDepartmentDraftExport(demoScope,demoDepartmentCourses,version);
  if(!output){setMessage('این نسخهٔ نمونه برای دریافت آماده نیست. نسخهٔ دیگری را انتخاب کنید.');return;}
  const url=URL.createObjectURL(new Blob([output[kind]],{type:kind==='csv'?'text/csv;charset=utf-8':'text/html;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='vahedchi-synthetic-department-v'+version.revision+'.'+kind;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const execute=(action:DraftAction)=>{
  const actor=action==='save'||action==='submit'?manager:education;
  const result=applyDepartmentDraftCommand(state,actor,{action,expectedRevision:current.revision,...(action==='save'?{snapshot}:{}),...(action==='return'?{note}:{})},demoDepartmentCourses,now);
  if(result.ok===false){setMessage(errors[result.reason]);return;}
  setState(result.state);setMessage('نسخه '+fa(current.revision+1)+' در حافظه آزمایشگاه ثبت شد.');setNote('');
 };
 return <section aria-label="نسخه‌بندی و تأیید نمونه" className="vh-department-panel space-y-3">
  <h4 className="flex items-center gap-2 font-bold"><ClipboardCheck aria-hidden="true" size={18}/> نسخه‌بندی و تأیید نمونه</h4>
  <p className="text-xs leading-7">شبیه‌سازی مدیر گروه و آموزش با دو حساب فرضی. نسخه‌ها فقط در حافظه این صفحه هستند؛ خروج یا بازنشانی آزمایشگاه آن‌ها را حذف می‌کند. هیچ تأیید رسمی یا ارسال به معیار انجام نمی‌شود.</p>
  <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">نسخه {fa(current.revision)} · {states[current.status]}</span><span className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">{dirty?'ویرایش‌های ثبت‌نشده':'مطابق نسخه نمونه'}</span><span className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">{fa(current.snapshot.sections.length)} گروه در نسخه</span></div>
  {editable&&!currentReview.readyForReview&&<p className="vh-department-note">نسخهٔ ثبت‌شده برای بررسی آماده نیست؛ ظرفیت و منابع را تکمیل و نسخهٔ تازه ثبت کنید.</p>}
  {editable&&<div className="flex flex-wrap gap-2">
   <button type="button" className="dc-secondary-action min-h-11 rounded-xl px-3 text-xs" onClick={()=>execute('save')}>ثبت نسخه نمونه</button>
   <button type="button" disabled={dirty||current.revision===0||current.status!=='draft'||!currentReview.readyForReview} className="dc-primary-action min-h-11 rounded-xl px-3 text-xs disabled:opacity-40" onClick={()=>execute('submit')}>ارسال نمونه برای بررسی</button>
  </div>}
  {current.status==='submitted'&&<div className="space-y-2">
   <p className="text-xs leading-6">آموزش فقط نسخه ارسال‌شده را بررسی می‌کند. {dirty?'ویرایش‌های جاری جزو این نسخه نیستند؛ برای ادامه ابتدا برنامه را برگشت دهید.':''}</p>
   <label className="block text-xs">دلیل برگشت<input aria-label="دلیل برگشت" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"/></label>
   <div className="flex flex-wrap gap-2"><button type="button" disabled={!note.trim()} className="dc-secondary-action min-h-11 rounded-xl px-3 text-xs disabled:opacity-40" onClick={()=>execute('return')}>برگشت برای اصلاح نمونه</button><button type="button" disabled={dirty||!currentReview.readyForReview} className="dc-primary-action min-h-11 rounded-xl px-3 text-xs disabled:opacity-40" onClick={()=>execute('approve')}>تأیید نسخه نمونه توسط آموزش</button></div>
  </div>}
  {current.status==='approved'&&<p className="text-xs leading-6">نسخه تأییدشده ثابت است. تغییرات جاری در آن اعمال نمی‌شوند.</p>}
  {canDownload&&<div className="space-y-2"><p className="vh-department-note">فایل نسخهٔ {fa(current.revision)} ({states[current.status]}) را دریافت می‌کنی؛ بدون اطلاعات خصوصی و مستقل از فیلتر جدول. {dirty?'ویرایش‌های ثبت‌نشده در این فایل نیستند. ':''}این خروجی برای انتشار رسمی نیست.</p><div className="flex flex-wrap gap-2"><button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>canDownload&&download('csv',current)}>دریافت CSV برنامه نمونه</button><button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>canDownload&&download('html',current)}>دریافت جدول HTML نمونه</button></div></div>}
  {message&&<p role="status" className="text-xs leading-6">{message}</p>}
  <details className="rounded-xl border border-slate-200 p-2 dark:border-slate-700"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-bold"><History aria-hidden="true" size={16}/> تاریخچه نسخه‌های نمونه</summary>
   {historicalReviewVersions.length>0&&<section aria-label="دریافت نسخه قبلی" className="mb-3 space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
    <label htmlFor={pastSelectId} className="block text-xs font-bold">نسخهٔ قبلی برای دریافت</label>
    <select id={pastSelectId} value={selectedPast?pastRevision:''} onChange={event=>setPastRevision(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900">
     <option value="">انتخاب نسخه</option>
     {historicalReviewVersions.map(v=><option key={v.revision} value={v.revision}>نسخه {fa(v.revision)} · {states[v.status]}</option>)}
    </select>
    <p className="text-xs leading-6">فقط فایل همان نسخهٔ نمونه را می‌گیری؛ برنامهٔ فعلی و ویرایش‌های ثبت‌نشده تغییر نمی‌کنند.</p>
    <div className="flex flex-wrap gap-2">
     <button type="button" disabled={!selectedPast} className="dc-secondary-action min-h-11 px-3 text-xs disabled:opacity-40" onClick={()=>selectedPast&&download('csv',selectedPast)}>دریافت CSV نسخهٔ انتخاب‌شده</button>
     <button type="button" disabled={!selectedPast} className="dc-secondary-action min-h-11 px-3 text-xs disabled:opacity-40" onClick={()=>selectedPast&&download('html',selectedPast)}>دریافت HTML نسخهٔ انتخاب‌شده</button>
    </div>
   </section>}
   <ol className="space-y-2">{[...state.versions].reverse().map(v=><li key={v.revision} className="rounded-lg bg-slate-50 p-2 text-xs leading-6 dark:bg-slate-800">نسخه {fa(v.revision)} · {states[v.status]} · {v.actorId==='fixture-manager'?'مدیر گروه نمونه':v.actorId==='fixture-education'?'آموزش نمونه':'آغاز آزمایش'} · {fa(v.snapshot.sections.length)} گروه {v.note&&<p>دلیل: {v.note}</p>}</li>)}</ol>
  </details>
 </section>;
}
