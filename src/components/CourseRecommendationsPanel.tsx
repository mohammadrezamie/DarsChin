import React,{useMemo,useState} from 'react';
import {BookOpen,CalendarClock,CheckCircle2,ChevronDown,GitBranch,Plus,Minus} from 'lucide-react';
import type {RecommendationsPanelProps,RecommendationPriorityFilter,RecommendationSelectionFilter} from './RecommendationsPanel';
import {recommendationCourseViews,filterRecommendationCourses,recommendationGroupAction} from '../domain/recommendation-course-view';

const fa=(n:number)=>n.toLocaleString('fa-IR');
const priorities={HIGH:'اولویت بالا',MEDIUM:'اولویت متوسط',LOW:'اولویت عادی'} as const;
const field='min-h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700';
export function CourseRecommendationsPanel({recommendations,evaluations,selectedOfferingIds,onToggleScheduleOffering,demandCourseIds=[],demandSurveyAvailable=false,onOpenDemand,onOpenSchedule,locked=false,analysisRefreshing=false}:RecommendationsPanelProps){
 const [search,setSearch]=useState(''),[priority,setPriority]=useState<RecommendationPriorityFilter>('all'),[selection,setSelection]=useState<RecommendationSelectionFilter>('all');
 const rows=useMemo(()=>recommendationCourseViews(recommendations,evaluations,selectedOfferingIds),[recommendations,evaluations,selectedOfferingIds]);
 const visible=filterRecommendationCourses(rows,search,priority,selection);
 const active=Boolean(search)||priority!=='all'||selection!=='all';
 const reset=()=>{setSearch('');setPriority('all');setSelection('all');};
 return <section className="vh-recommendations space-y-4" data-student-recommendations data-course-recommendations dir="rtl">
  <header className="vh-recommendation-intro vh-course-rec-intro p-4">
   <div><h3 className="font-bold text-base">پیشنهاد درس براساس چارت تحصیلی</h3><p className="text-xs leading-7">اولویت هر درس بر اساس چارت و مسیر پیش‌نیازهاست؛ مجوز اخذ یا ثبت رسمی نیست. گروه و استاد را خودت انتخاب کن.</p></div>
   <div className="vh-course-rec-metrics">
    {[['درس پیشنهادی',rows.length],['اولویت بالا',rows.filter(r=>r.recommendation.priority==='HIGH').length],['در برنامه',rows.filter(r=>r.selected).length]].map(([label,count])=><div key={label}><strong>{fa(Number(count))}</strong><span>{label}</span></div>)}
   </div>
  </header>
  {analysisRefreshing&&<p role="status" className="vh-department-note">تحلیل برنامه در حال به‌روزرسانی است؛ انتخاب گروه تا دریافت نتیجه جدید غیرفعال است.</p>}
  {demandSurveyAvailable&&<p className="vh-department-note">نیازسنجی تنها یادآوری است و محدودیت انتخاب درس ایجاد نمی‌کند. {onOpenDemand&&<button type="button" className="min-h-11 underline" onClick={onOpenDemand}>رفتن به نیازسنجی</button>}</p>}
  {rows.length>0&&<div className="vh-recommendation-tools p-3">
   <div className="vh-records-filters grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    <label className="vh-records-field"><span>جست‌وجوی پیشنهادها</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="نام یا کد درس" className={field}/></label>
    <label className="vh-records-field"><span>اولویت پیشنهاد</span><select value={priority} onChange={e=>setPriority(e.target.value as RecommendationPriorityFilter)} className={field}><option value="all">همه اولویت‌ها</option>{Object.entries(priorities).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <label className="vh-records-field"><span>وضعیت در برنامه</span><select value={selection} onChange={e=>setSelection(e.target.value as RecommendationSelectionFilter)} className={field}><option value="all">همه پیشنهادها</option><option value="selected">در برنامه</option><option value="unselected">خارج از برنامه</option></select></label>
   </div>
   <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p role="status" className="text-sm">{fa(visible.length)} درس از {fa(rows.length)} پیشنهاد</p>{active&&<button type="button" onClick={reset} className="vh-records-clear min-h-11 rounded-xl border px-3 text-sm">پاک کردن فیلترهای پیشنهاد</button>}</div>
  </div>}
  {!visible.length&&<p className="vh-recommendation-empty p-5 text-sm" role="status">{rows.length?'پیشنهادی با این فیلترها پیدا نشد.':'در گزارش فعلی پیشنهاد قابل اتکا یافت نشد؛ این به معنی تکمیل تمام درس‌ها نیست.'}</p>}
  {visible.map(row=>{
   const rec=row.recommendation;
   return <article key={rec.courseId} data-recommendation-row data-recommendation-course={rec.courseId} data-priority={rec.priority} data-selected={row.selected} className="vh-recommendation-row space-y-3">
    <div className="vh-course-rec-heading">
     <div className="min-w-0"><h4 className="vh-recommendation-name font-bold">{rec.courseName}</h4><p className="text-xs leading-6"><bdi>{rec.courseCode}</bdi> · {fa(rec.units)} واحد · {rec.category}</p></div>
     <div className="vh-course-rec-score"><strong>{fa(rec.score)}</strong><span>{priorities[rec.priority]}</span></div>
    </div>
    <div className="vh-course-rec-meta"><span><BookOpen size={15} aria-hidden="true"/>{fa(row.groups.filter(g=>g.eligible).length)} گروه قابل انتخاب در گزارش</span><span><GitBranch size={15} aria-hidden="true"/>{fa(rec.unlockedFutureCoursesCount)} درس در مسیر پیش‌نیازی</span>{row.selected&&<span><CheckCircle2 size={15} aria-hidden="true"/> {row.selectedCount>1?'چند گروه در برنامه؛ نیازمند تعیین گروه اصلی':'در برنامه'}</span>}{demandSurveyAvailable&&demandCourseIds.includes(rec.courseId)&&<span>درخواست‌شده در نیازسنجی</span>}</div>
    {rec.reasons.length>0&&<p className="text-xs leading-7">{rec.reasons[0]}</p>}
    <details className="vh-course-rec-details"><summary><span>دلایل اولویت و مسیر پیش‌نیاز</span><ChevronDown size={16} aria-hidden="true"/></summary><ul className="list-disc ps-5 text-xs leading-7">{rec.reasons.map((r,i)=><li key={i}>{r}</li>)}</ul>{rec.unlockedCourseNames.length>0&&<p className="text-xs leading-7">درس‌های مرتبط: {rec.unlockedCourseNames.join('، ')}. گذراندن این درس به تنهایی مجوز همهٔ این دروس نیست.</p>}</details>
    <details className="vh-course-rec-details" data-recommendation-groups><summary><span>مقایسه استادان و گروه‌ها ({fa(row.groups.length)})</span><ChevronDown size={16} aria-hidden="true"/></summary>
     {row.hasUnresolvedSelection&&<p className="text-xs leading-7" role="status">برخی گروه‌های برنامه با گزارش فعلی قابل تطبیق نیستند؛ ابتدا برنامه را بررسی کن.</p>}
     {!row.groups.length&&<p className="text-xs">گروه قابل تطبیق در گزارش فعلی موجود نیست.</p>}
     <div className="vh-course-rec-group-list">{row.groups.map(g=>{
      const e=g.evaluation,action=recommendationGroupAction(row,g,locked||analysisRefreshing);
      return <div key={e.offeringId} className="vh-course-rec-group" data-recommendation-offering={e.offeringId} data-group-action={action}>
       <div className="min-w-0"><strong className="text-sm">{e.instructor||'استاد نامشخص'}</strong><p className="text-xs leading-6">گروه <bdi>{e.groupCode||'نامشخص'}</bdi>{g.selected?' · در برنامه':''}</p><p className="flex items-center gap-1 text-xs leading-6"><CalendarClock size={15} aria-hidden="true"/>{e.dayOfWeek||'روز نامشخص'} · <bdi>{e.startTime||'؟'}–{e.endTime||'؟'}</bdi></p><p className="text-xs leading-6">امتحان: {e.examDate||'نامشخص'} · ظرفیت کل: {Number.isFinite(e.capacity)?fa(e.capacity):'نامشخص'}{e.enrolledCountKnown===true&&Number.isFinite(e.enrolledCount)?' · ثبت‌نام گزارش‌شده: '+fa(e.enrolledCount):' · تعداد ثبت‌نام نامشخص'}</p><p className="text-xs leading-6">{g.ambiguous?'شناسه گروه تکراری؛ نیازمند بررسی':g.eligible?'قابل انتخاب در گزارش فعلی':e.primaryReason||'مجوز انتخاب تأیید نشده'}</p></div>
       {action==='manage'?<button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" disabled={!onOpenSchedule} onClick={onOpenSchedule}>مدیریت گروه در برنامه</button>:<button type="button" className="vh-recommendation-action min-h-11 rounded-xl px-3 text-xs flex items-center justify-center gap-1" disabled={action==='blocked'} aria-pressed={g.selected} onClick={()=>{if(action==='add'||action==='remove')onToggleScheduleOffering(e.offeringId);}}>{g.selected?<Minus size={15} aria-hidden="true"/>:<Plus size={15} aria-hidden="true"/>}{action==='blocked'?'نیازمند بررسی':g.selected?'حذف از برنامه':'افزودن به برنامه'}</button>}
      </div>;
     })}</div>
    </details>
   </article>;
  })}
 </section>;
}
