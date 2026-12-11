import React,{useMemo,useState} from 'react';
import {CalendarDays,Users,Plus,Trash2,RotateCcw} from 'lucide-react';
import {CLASS_WEEKDAYS} from '../domain/plan-conflicts';
import {departmentCourses,reviewDepartmentDraft,type DraftSection,type TeachingWindow,type PlanIssueCode} from '../domain/department-offering-planner';
import {demoScope,demoDepartmentCourses,demoTeachingResources,demoSections} from '../demo/department-planner-fixture';

const labels:Record<PlanIssueCode,string>={'duplicate-section':'شناسه گروه تکراری','course-outside-scope':'درس خارج از مالکیت گروه','unknown-instructor':'استاد نامشخص','instructor-not-authorized':'مجوز تدریس این درس یا نقش تأیید نشده','capacity-invalid':'ظرفیت نامعتبر','missing-session':'جلسه تعریف نشده','invalid-time':'زمان جلسه نامعتبر','outside-availability':'خارج از زمان حضور استاد','instructor-overlap':'هم‌پوشانی زمان تدریس استاد','workload-unknown':'سقف یا تعهد تدریس نامشخص','workload-exceeded':'بیش از سقف تدریس','resource-data-invalid':'اطلاعات حضور یا تعهد ناقص'};
const fa=(n:number)=>n.toLocaleString('fa-IR');
const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const field='min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900';
const courseList=departmentCourses(demoScope,demoDepartmentCourses);
export function DepartmentPlanningDemo(){
 const [sections,setSections]=useState<DraftSection[]>(()=>demoSections.map(s=>({...s,sessions:s.sessions.map(x=>({...x}))})));
 const [serial,setSerial]=useState(3);
 const review=useMemo(()=>reviewDepartmentDraft(demoScope,demoDepartmentCourses,demoTeachingResources,sections),[sections]);
 const update=(id:string,patch:Partial<DraftSection>)=>setSections(old=>old.map(s=>s.id===id?{...s,...patch}:s));
 const changeSession=(id:string,index:number,patch:Partial<TeachingWindow>)=>setSections(old=>old.map(s=>s.id===id?{...s,sessions:s.sessions.map((session,i)=>i===index?{...session,...patch}:session)}:s));
 const name=(id:string)=>courseList.find(c=>c.id===id)?.name??'درس نامشخص';
 const teacher=(id:string)=>demoTeachingResources.find(r=>r.id===id)?.name??'استاد تعیین نشده';
 return <section aria-label="آزمایشگاه برنامه‌ریزی ارائه ترم آینده" className="space-y-4 rounded-3xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 sm:p-5" dir="rtl">
  <header className="dc-workspace-hero rounded-2xl border p-4" data-tone="violet">
   <h3 className="flex items-center gap-2 text-lg font-black"><CalendarDays aria-hidden="true" size={22}/> برنامه‌ریزی ارائه ترم آینده</h3>
   <p className="mt-2 text-xs leading-7">محیط آزمایشی · کارشناسی برق · نیمسال آینده فرضی. تمام نام‌ها، ظرفیت‌ها، تقاضا و سقف‌های تدریس ساختگی هستند. هیچ اطلاعاتی ذخیره یا منتشر نمی‌شود.</p>
   <p className="mt-1 text-xs leading-7">کلاس‌های استادان مختلف می‌توانند هم‌زمان باشند؛ فقط منابع تدریس بررسی می‌شوند.</p>
  </header>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
   {[{label:'درس متعلق به گروه',value:courseList.length},{label:'گروه پیش‌نویس',value:sections.length},{label:'هشدار منابع',value:review.issues.length}].map(item=><div key={item.label} className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800"><strong className="block text-xl">{fa(item.value)}</strong><span className="text-xs">{item.label}</span></div>)}
  </div>
  <div className="space-y-2" aria-label="پوشش تقاضای نمونه">
   <h4 className="font-bold">پوشش تقاضا</h4>
   {review.coverage.map(row=><article key={row.courseId} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <strong className="text-sm">{name(row.courseId)}</strong>
    <p className="mt-1 text-xs leading-6">تقاضا: {row.demand===null?'نامشخص':fa(row.demand)} · ظرفیت پیش‌نویس: {row.capacity===null?'نیازمند بررسی':fa(row.capacity)} · کسری: {row.unmet===null?'نامشخص':fa(row.unmet)}</p>
   </article>)}
  </div>
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">ویرایش گروه‌ها</h4><div className="flex gap-2">
   <button type="button" className="dc-primary-action inline-flex min-h-11 items-center gap-1 px-3 text-xs" disabled={sections.length>=20} onClick={()=>{setSections(old=>[...old,{id:'s'+serial,courseId:courseList[0].id,instructorId:'',capacity:null,sessions:[{day:'شنبه',start:'08:00',end:'10:00'}]}]);setSerial(n=>n+1);}}><Plus size={16}/> افزودن گروه نمونه</button>
   <button type="button" className="dc-secondary-action inline-flex min-h-11 items-center gap-1 px-3 text-xs" onClick={()=>{setSections(demoSections.map(s=>({...s,sessions:s.sessions.map(x=>({...x}))})));setSerial(3);}}><RotateCcw size={16}/> بازنشانی نمونه</button>
  </div></div>
  {sections.map((s,index)=><article key={s.id} aria-label={'گروه نمونه '+fa(index+1)} className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
   <div className="flex items-center justify-between"><strong>گروه {fa(index+1)}</strong><button type="button" aria-label={'حذف گروه نمونه '+fa(index+1)} className="min-h-11 min-w-11 text-rose-700 dark:text-rose-300" onClick={()=>setSections(old=>old.filter(x=>x.id!==s.id))}><Trash2 aria-hidden="true" size={18}/></button></div>
   <div className="grid gap-2 sm:grid-cols-3">
    <label className="text-xs font-bold">درس<select className={field} value={s.courseId} onChange={e=>update(s.id,{courseId:e.target.value})}>{courseList.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="text-xs font-bold">استاد<select className={field} value={s.instructorId} onChange={e=>update(s.id,{instructorId:e.target.value})}><option value="">تعیین نشده</option>{demoTeachingResources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label className="text-xs font-bold">ظرفیت<input className={field} type="number" min={1} value={s.capacity??''} onChange={e=>update(s.id,{capacity:e.target.value===''?null:Number(e.target.value)})}/></label>
   </div>
   {s.sessions.map((session,i)=><div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    <label className="text-xs">روز<select className={field} value={session.day} onChange={e=>changeSession(s.id,i,{day:e.target.value})}>{CLASS_WEEKDAYS.map(day=><option key={day}>{day}</option>)}</select></label>
    <label className="text-xs">شروع<input type="time" className={field} value={session.start} onChange={e=>changeSession(s.id,i,{start:e.target.value})}/></label>
    <label className="text-xs">پایان<input type="time" className={field} value={session.end} onChange={e=>changeSession(s.id,i,{end:e.target.value})}/></label>
    <button type="button" className="dc-secondary-action min-h-11 self-end text-xs" onClick={()=>update(s.id,{sessions:s.sessions.filter((_,j)=>i!==j)})}>حذف جلسه</button>
   </div>)}
   <button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" disabled={s.sessions.length>=5} onClick={()=>update(s.id,{sessions:[...s.sessions,{day:'دوشنبه',start:'08:00',end:'10:00'}]})}>افزودن جلسه</button>
   {review.issues.filter(issue=>issue.sectionId===s.id).map((issue,i)=><p key={i} className="text-xs font-bold text-amber-900 dark:text-amber-200">{labels[issue.code]}</p>)}
  </article>)}
  <section aria-label="برنامه هفتگی گروه" className="space-y-2"><h4 className="font-bold">برنامه هفتگی گروه</h4><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
   {review.timetable.map(day=><article key={day.day} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><strong className="text-sm">{day.day}</strong>
    {day.sessions.length?day.sessions.map(session=><div key={session.sectionId+':'+session.index} className={'mt-2 rounded-lg p-2 text-xs leading-6 '+(session.valid?'bg-teal-50 dark:bg-teal-950':'bg-amber-50 dark:bg-amber-950')}><p className="font-bold">{name(session.courseId)}</p><p>{teacher(session.instructorId)}</p><bdi>{clock(session.start)}–{clock(session.end)}</bdi></div>):<p className="text-xs text-slate-500">بدون کلاس</p>}
   </article>)}
  </div></section>
  <section aria-label="بار تدریس نمونه" className="space-y-2"><h4 className="flex items-center gap-2 font-bold"><Users aria-hidden="true" size={18}/> بار تدریس هفتگی (دقیقه)</h4>
   {review.workloads.map(row=><div key={row.resourceId} className="rounded-xl border border-slate-200 p-3 text-xs leading-7 dark:border-slate-700"><strong>{teacher(row.resourceId)}</strong> · پیش‌نویس {fa(row.planned)} · تعهد قبلی {row.committed===null?'نامشخص':fa(row.committed)} · سقف نمونه {row.limit===null?'نامشخص':fa(row.limit)}</div>)}
  </section>
  <p role="status" className="rounded-xl bg-slate-50 p-3 text-xs leading-6 dark:bg-slate-800">{review.valid?'در داده‌های نمونه، مانع منابع یافت نشد؛ این نتیجه تأیید رسمی نیست.':'پیش‌نویس دارای هشدار منابع است؛ موارد بالا را بررسی کنید.'}</p>
 </section>;
}
