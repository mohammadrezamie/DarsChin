import React,{useMemo,useState} from 'react';
import {reviewCohortAllocations,suggestNextCohortAllocation,previewCohortAllocationBatch,type CohortAllocation,type AllocationIssue} from '../domain/cohort-allocation';
import {intakeCourses,intakeHeadcount} from '../demo/cohort-allocation-fixture';
import {buildCohortHandoffCsv} from '../domain/cohort-handoff-csv';
const fa=(n:number)=>n.toLocaleString('fa-IR');
const issueLabels:Record<AllocationIssue,string>={'invalid-catalog':'فهرست گروه‌ها نامعتبر','invalid-cohort-size':'تعداد ورودی نامعتبر','invalid-pattern':'نام یا سهمیه الگو نامعتبر','missing-course':'درس بدون گروه','invalid-group':'گروه خارج از فهرست','schedule-conflict':'تداخل یا زمان نامعتبر','exam-unknown':'اطلاعات امتحان ناقص','capacity-unknown':'ظرفیت تأیید نشده','capacity-exceeded':'بیش از ظرفیت مشترک','cohort-exceeded':'بیش از تعداد ورودی'};
const field='vh-department-field min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900';
export function CohortAllocationDemo(){
 const [headcount,setHeadcount]=useState(intakeHeadcount);
 const [quota,setQuota]=useState(50);
 const [required,setRequired]=useState(intakeCourses.map(c=>c.id));
 const [patterns,setPatterns]=useState<CohortAllocation[]>([]);
 const [serial,setSerial]=useState(1);
 const [message,setMessage]=useState('');
 const [proposal,setProposal]=useState<{base:CohortAllocation[];courses:typeof intakeCourses;headcount:number;quota:number;result:ReturnType<typeof previewCohortAllocationBatch>}|null>(null);
 const courses=useMemo(()=>intakeCourses.filter(c=>required.includes(c.id)),[required]);
 const review=useMemo(()=>reviewCohortAllocations(courses,headcount,patterns),[courses,headcount,patterns]);
 const currentProposal=proposal?.base===patterns&&proposal.courses===courses&&proposal.headcount===headcount&&proposal.quota===quota?proposal.result:null;
 const update=(id:string,patch:Partial<CohortAllocation>)=>setPatterns(old=>old.map(p=>p.id===id?{...p,...patch}:p));
 const download=()=>{
  const csv=buildCohortHandoffCsv(courses,headcount,patterns);if(csv===null)return;
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='vahedchi-synthetic-cohort.csv';document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const add=(automatic:boolean)=>{
  if(patterns.length>=20)return;
  let selections:Record<string,string>={};
  if(automatic){
   const result=suggestNextCohortAllocation(courses,headcount,patterns,quota);
   if(!result.option){setMessage('الگوی کامل با سهمیه فعلی پیدا نشد یا ابتدا باید هشدارهای قبلی بررسی شوند.');return;}
   selections=Object.fromEntries(result.option.selections.map(s=>[s.courseId,s.groupId]));
  }
  setPatterns(old=>[...old,{id:'pattern-'+serial,name:'الگوی '+fa(serial),quota,selections}]);
  setSerial(n=>n+1);setMessage('');
 };
 return <section aria-label="الگوچین ورودی جدید نمونه" dir="rtl" className="vh-department-planner space-y-4" data-cohort-allocation data-handoff-ready={review.readyForHandoff}>
  <header className="vh-department-intro rounded-2xl border p-4"><h3 className="text-lg font-black">الگوچین انتخاب واحد ورودی جدید</h3><p className="mt-2 text-xs leading-7">کارشناسی برق · ورودی و نیمسال فرضی · گروه‌ها و ظرفیت‌ها ساختگی‌اند. این الگوها رزرو یا ثبت رسمی نیستند و با خروج از صفحه حذف می‌شوند.</p></header>
  <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-bold">تعداد نودانشجویان<input aria-label="تعداد نودانشجویان" type="number" min={1} className={field} value={headcount} onChange={e=>setHeadcount(Number(e.target.value))}/></label><label className="text-xs font-bold">سهمیه الگوی جدید<input aria-label="سهمیه الگوی جدید" type="number" min={1} className={field} value={quota} onChange={e=>setQuota(Number(e.target.value))}/></label></div>
  <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><legend className="text-xs font-bold">دروس لازم ورودی از فهرست ارائه نمونه</legend>
   {intakeCourses.map(c=><label key={c.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={patterns.length>0} checked={required.includes(c.id)} onChange={e=>setRequired(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/>{c.name} · {fa(c.groups.length)} گروه</label>)}
   {patterns.length>0&&<p className="text-xs">برای تغییر مجموعه دروس، ابتدا الگوهای موجود را حذف کنید.</p>}
  </fieldset>
  <div className="vh-department-metrics" aria-label="خلاصهٔ تخصیص ورودی">{[{label:'ورودی',n:headcount},{label:'سهمیه الگوها',n:review.allocated},{label:'سهمیه قابل بررسی',n:review.ready},{label:'باقی‌مانده',n:review.unallocated}].map(x=><div key={x.label} ><strong>{x.n===null?'نامشخص':fa(x.n)}</strong><span>{x.label}</span></div>)}</div>
  <div className="flex flex-wrap gap-2"><button type="button" disabled={patterns.length>=20} className="dc-primary-action min-h-11 rounded-xl px-3 text-xs" onClick={()=>add(true)}>پیشنهاد الگوی بعدی</button><button type="button" disabled={patterns.length>=20} className="dc-secondary-action min-h-11 rounded-xl px-3 text-xs" onClick={()=>add(false)}>ساخت دستی الگو</button></div>
  <div className="vh-department-panel space-y-2">
   <h4>پیشنهاد چند الگو با ظرفیت مشترک</h4>
   <p className="vh-department-note">پیش‌نمایش حداکثر {fa(Math.max(0,20-patterns.length))} الگوی جدید؛ اگر تعداد باقی‌مانده کمتر از سهمیه باشد، الگوی آخر کوچک‌تر خواهد بود. این جست‌وجو محدود است و بهینه بودن کل تخصیص را تضمین نمی‌کند.</p>
   <button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" disabled={patterns.length>=20} onClick={()=>setProposal({base:patterns,courses,headcount,quota,result:previewCohortAllocationBatch(courses,headcount,patterns,quota,20-patterns.length)})}>پیش‌نمایش پیشنهاد چند الگو</button>
   {currentProposal&&<div role="region" aria-label="پیشنهاد چند الگو" className="space-y-2">
    <p role="status">{fa(currentProposal.additions.length)} الگوی جدید · {fa(currentProposal.review.ready)} نفر قابل بررسی · {currentProposal.review.unallocated===null?'نامشخص':fa(currentProposal.review.unallocated)} نفر باقی‌مانده</p>
    {currentProposal.additions.length>0&&<><ul>{currentProposal.additions.map(p=><li key={p.id}>{p.name} · {fa(p.quota)} نفر</li>)}</ul><button type="button" className="dc-primary-action min-h-11 px-3 text-xs" onClick={()=>{setPatterns(old=>old===proposal?.base&&currentProposal.review.readyForHandoff?[...old,...currentProposal.additions]:old);setProposal(null);}}>افزودن الگوهای پیشنهادی</button></>}
    <button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>setProposal(null)}>بستن پیش‌نمایش</button>
   </div>}
  </div>
  {message&&<p role="status" className="text-xs leading-6">{message}</p>}
  <section className="vh-department-panel space-y-2" aria-label="ظرفیت مشترک گروه‌ها">
   <h4>ظرفیت مشترک گروه‌ها</h4>
   <div className="vh-department-table" role="region" aria-label="جدول ظرفیت گروه‌ها" tabIndex={0}><table>
    <thead><tr><th scope="col">درس و گروه</th><th scope="col">ظرفیت نمونه</th><th scope="col">تخصیص</th><th scope="col">مانده</th></tr></thead>
    <tbody>{review.groups.map(g=><tr key={g.groupId}><th scope="row">{courses.find(c=>c.id===g.courseId)?.name} · <bdi>{courses.find(c=>c.id===g.courseId)?.groups.find(x=>x.id===g.groupId)?.groupCode}</bdi></th><td>{g.capacity===null?'نامشخص':fa(g.capacity)}</td><td>{fa(g.allocated)}</td><td>{g.remaining===null?'نامشخص':g.remaining<0?'کسری '+fa(-g.remaining):fa(g.remaining)}</td></tr>)}</tbody>
   </table></div>
  </section>
  {review.global.map(i=><p key={i} className="text-xs font-bold text-amber-900 dark:text-amber-200">{issueLabels[i]}</p>)}
  {patterns.map((p,index)=>{const row=review.rows[index];return <article key={p.id} aria-label={'الگوی ورودی '+fa(index+1)} className="vh-department-panel space-y-2">
   <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs">نام الگو<input aria-label="نام الگو" className={field} maxLength={80} value={p.name} onChange={e=>update(p.id,{name:e.target.value})}/></label><label className="w-24 text-xs">سهمیه<input aria-label="سهمیه الگو" className={field} type="number" min={1} value={p.quota} onChange={e=>update(p.id,{quota:Number(e.target.value)})}/></label><button type="button" className="dc-secondary-action min-h-11 px-2 text-xs" onClick={()=>setPatterns(old=>old.filter(x=>x.id!==p.id))}>حذف الگو</button></div>
   <details className="vh-cohort-course-details"><summary>مشاهده و ویرایش گروه‌های این الگو</summary>
   {courses.map(c=><div key={c.id} className="space-y-1"><label className="block text-xs font-bold">{c.name}<select aria-label={c.name} value={p.selections[c.id]??''} className={field} onChange={e=>update(p.id,{selections:{...p.selections,[c.id]:e.target.value}})}><option value="">انتخاب گروه</option>{c.groups.map(g=>{const left=review.groups.find(x=>x.groupId===g.id)?.remaining;return <option key={g.id} value={g.id}>گروه {g.groupCode} · {g.instructor} · مانده مشترک {left===null||left===undefined?'نامشخص':fa(left)}</option>})}</select></label>
    {c.groups.filter(g=>g.id===p.selections[c.id]).map(g=><p key={g.id} className="text-xs leading-6">{g.instructor} · {g.sessions.map(x=>x.day+' '+x.start+'–'+x.end).join('، ')}</p>)}</div>)}
   </details>
   {row.option&&<p className="text-xs">روز حضور: {fa(row.option.physicalDays)} · فاصله کلاس‌ها: {fa(row.option.gapMinutes)} دقیقه</p>}
   {row.issues.length?<p className="text-xs font-bold leading-6 text-amber-900 dark:text-amber-200">{row.issues.map(i=>issueLabels[i]).join(' · ')}</p>:<p className="text-xs font-bold text-teal-800 dark:text-teal-200">الگوی نمونه قابل بررسی</p>}
  </article>})}
  <section aria-label="پیش‌نمایش تحویل الگوها به آموزش" className="vh-department-panel space-y-2"><h4 className="font-bold">پیش‌نمایش تحویل الگوها به آموزش</h4>
   {!review.readyForHandoff?<p className="text-xs leading-6">برای تهیه بسته، الگوها و ظرفیت‌های مشترک باید بدون هشدار باشند.</p>:<>
    <p className="text-xs leading-6">{fa(review.ready)} نفر در بسته نمونه؛ {fa(review.unallocated??0)} نفر هنوز بدون الگو. این فهرست صرفاً برای بررسی آموزش است.</p>
    <button type="button" className="dc-primary-action min-h-11 px-3 text-xs" onClick={download}>دریافت بسته نمونه CSV</button>
    <p className="vh-department-note">قابل بازکردن در Excel؛ شامل الگو، سهمیه، گروه، استاد، کلاس و امتحان. فایل رزرو یا ثبت رسمی نیست.</p>
    {patterns.map(p=><article key={p.id} className="rounded-lg bg-slate-50 p-2 text-xs leading-7 dark:bg-slate-800"><strong>{p.name} · {fa(p.quota)} نفر</strong>{courses.map(c=>{const g=c.groups.find(g=>g.id===p.selections[c.id])!;return <p key={c.id}>{c.name} · گروه {g.groupCode} · {g.instructor} · {g.sessions.map(s=>s.day+' '+s.start+'–'+s.end).join('، ')}</p>})}</article>)}
   </>}
  </section>
 </section>;
}
