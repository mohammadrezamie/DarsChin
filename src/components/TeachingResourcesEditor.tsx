import React from 'react';
import {Users,Plus,Trash2} from 'lucide-react';
import {CLASS_WEEKDAYS} from '../domain/plan-conflicts';
import {parseTeachingWindow,type DepartmentCourse,type DraftSection,type TeachingResource,type TeachingWindow} from '../domain/department-offering-planner';
import {changeTeachingRole,changeTeachingAffiliation} from '../domain/teaching-resource-editor';

const roles:Record<TeachingResource['role'],string>={faculty:'عضو هیئت علمی',visiting:'استاد مدعو',assistant:'دستیار آموزشی',unknown:'نامشخص'};
const field='vh-department-field min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900';
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function TeachingResourcesEditor({resources,courses,sections,onUpdate,onAdd,onRemove}:{
 resources:readonly TeachingResource[];courses:readonly DepartmentCourse[];sections:readonly DraftSection[];
 onUpdate:(id:string,patch:Partial<Omit<TeachingResource,'id'>>)=>void;onAdd:()=>void;onRemove:(id:string)=>void;
}){
 const renderWindows=(r:TeachingResource,key:'availability'|'commitments',label:string)=>{
  const rows=r[key];
  const edit=(index:number,patch:Partial<TeachingWindow>)=>onUpdate(r.id,{[key]:rows.map((row,i)=>i===index?{...row,...patch}:row)});
  return <fieldset className="space-y-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
   <legend className="px-1 text-xs font-bold">{label}</legend>
   {rows.length===0&&<p className="text-xs text-slate-600 dark:text-slate-300">هیچ بازه‌ای وارد نشده است.</p>}
   {rows.map((w,index)=><div key={index} className="space-y-1">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
     <label className="text-xs">روز<select aria-label={label+' روز '+fa(index+1)} className={field} value={w.day} onChange={e=>edit(index,{day:e.target.value})}>{CLASS_WEEKDAYS.map(day=><option key={day}>{day}</option>)}</select></label>
     <label className="text-xs">شروع<input aria-label={label+' شروع '+fa(index+1)} className={field} type="time" value={w.start} onChange={e=>edit(index,{start:e.target.value})}/></label>
     <label className="text-xs">پایان<input aria-label={label+' پایان '+fa(index+1)} className={field} type="time" value={w.end} onChange={e=>edit(index,{end:e.target.value})}/></label>
     <button type="button" className="dc-secondary-action min-h-11 self-end text-xs" aria-label={'حذف '+label+' '+fa(index+1)} onClick={()=>onUpdate(r.id,{[key]:rows.filter((_,i)=>i!==index)})}>حذف بازه</button>
    </div>
    {!parseTeachingWindow(w)&&<p className="text-xs text-amber-900 dark:text-amber-200">بازه نامعتبر است؛ ساعت پایان باید بعد از شروع باشد.</p>}
   </div>)}
   <button type="button" disabled={rows.length>=14} className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>onUpdate(r.id,{[key]:[...rows,{day:'شنبه',start:'08:00',end:'10:00'}]})}>افزودن {label}</button>
  </fieldset>;
 };
 return <section aria-label="مدیریت منابع تدریس نمونه" className="vh-department-panel space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="flex items-center gap-2 font-bold"><Users aria-hidden="true" size={18}/> مدیریت منابع تدریس نمونه</h4>
   <button type="button" disabled={resources.length>=12} onClick={onAdd} className="dc-primary-action inline-flex min-h-11 items-center gap-1 px-3 text-xs"><Plus aria-hidden="true" size={16}/> افزودن عضو نمونه</button>
  </div>
  <p className="text-xs leading-7 text-slate-600 dark:text-slate-300">سقف تدریس برحسب دقیقهٔ هفتگی و مجوز تدریس مستقل باید صریحاً تعیین شوند. تغییر نقش مجوز تدریس ایجاد نمی‌کند. داده‌ها فقط برای آزمایش هستند.</p>
  {resources.map((r,index)=>{
   const assigned=sections.filter(s=>s.instructorId===r.id);
   return <details key={r.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
    <summary className="min-h-11 cursor-pointer text-sm font-bold">{r.name||'عضو بدون نام'} · {r.affiliation==='external'?'استاد سایر گروه‌ها':roles[r.role]} · {fa(assigned.length)} گروه</summary>
    <article aria-label={'منبع تدریس '+fa(index+1)} className="space-y-3">
     <div className="grid gap-2 sm:grid-cols-3">
      <label className="text-xs">نام نمونه<input aria-label="نام نمونه" className={field} maxLength={80} value={r.name} onChange={e=>onUpdate(r.id,{name:e.target.value})}/></label>
      <label className="text-xs">نقش<select aria-label="نقش" className={field} value={r.role} onChange={e=>onUpdate(r.id,changeTeachingRole(r,e.target.value as TeachingResource['role']))}>{Object.entries(roles).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label className="text-xs">سقف دقیقه هفتگی<input aria-label="سقف دقیقه هفتگی" className={field} type="number" min={0} step={1} value={r.maxWeeklyMinutes??''} onChange={e=>onUpdate(r.id,{maxWeeklyMinutes:e.target.value===''?null:Number(e.target.value)})}/></label>
     </div>
     <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs">وابستگی گروه<select aria-label="وابستگی گروه" className={field} value={r.affiliation??'home'} onChange={e=>onUpdate(r.id,changeTeachingAffiliation(r,e.target.value as 'home'|'external'))}><option value="home">گروه خودی</option><option value="external">سایر گروه‌ها</option></select></label>{r.affiliation==='external'&&<label className="text-xs">گروه مبدأ<input aria-label="گروه مبدأ" className={field} maxLength={100} value={r.externalDepartment??''} onChange={e=>onUpdate(r.id,{externalDepartment:e.target.value,mayLead:false})}/></label>}</div>
     <label className="flex min-h-11 items-center gap-2 text-xs font-bold"><input type="checkbox" checked={r.mayLead} onChange={e=>onUpdate(r.id,{mayLead:e.target.checked})}/> مجوز صریح تدریس مستقل (نمونه)</label>
     <fieldset className="space-y-1"><legend className="text-xs font-bold">دروس مجاز نمونه</legend>{courses.map(course=><label key={course.id} className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={r.eligibleCourseIds.includes(course.id)} onChange={e=>onUpdate(r.id,{eligibleCourseIds:e.target.checked?[...new Set([...r.eligibleCourseIds,course.id])]:r.eligibleCourseIds.filter(id=>id!==course.id)})}/>{course.name}</label>)}</fieldset>
     {renderWindows(r,'availability','زمان حضور')}
     {renderWindows(r,'commitments','تعهد قبلی')}
     <button type="button" aria-label={'حذف منبع تدریس '+fa(index+1)} disabled={assigned.length>0} onClick={()=>onRemove(r.id)} className="dc-secondary-action inline-flex min-h-11 items-center gap-2 px-3 text-xs text-rose-700 disabled:opacity-40 dark:text-rose-300"><Trash2 aria-hidden="true" size={16}/> حذف عضو</button>
     {assigned.length>0&&<p className="text-xs leading-6">برای حذف عضو، ابتدا استاد گروه‌های وابسته را تغییر دهید. گروه‌ها خودکار حذف نمی‌شوند.</p>}
    </article>
   </details>;
  })}
 </section>;
}
