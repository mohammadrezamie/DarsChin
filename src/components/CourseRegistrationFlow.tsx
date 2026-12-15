import React, { useEffect, useMemo, useRef, useState } from 'react';
import {createTeacherChoiceReviewer,filterTeacherChoices,teacherReportInventory,type TeacherChoiceFilter} from '../domain/teacher-choice-review';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CheckCircle2, ChevronDown, Search, CalendarDays, Clock, Sparkles, Zap } from 'lucide-react';
import type { CourseEligibilityResult, CourseRecommendation, StudentAcademicProfile } from '../types';
import { StudentWishlistBuilder } from './StudentWishlistBuilder';
import {studentCatalogContextKey} from '../domain/student-course-discovery';
import { RegistrationLaunchpad } from './RegistrationLaunchpad';
import { SmartScheduleBuilder } from './SmartScheduleBuilder';
import { canPrioritizeOffering, currentPrimaryCoverage, orderedChosenCourses, selectedGroupsByCourse } from '../domain/student-flow-stage';

interface Props {
  stage: 'courses' | 'preferences';
  onStage: (value: 'courses' | 'preferences', restoreKeyboardFocus?: boolean) => void;
  curriculumId: string | null;
  profile: StudentAcademicProfile | null;
  evaluations: CourseEligibilityResult[];
  recommendations: CourseRecommendation[];
  wishlistCourseIds: string[];
  selectedOfferingIds: string[];
  coursePriorities: string[];
  offeringPriorities: Record<string, string[]>;
  onSaveWishlist: (ids: string[]) => Promise<boolean>;
  onPrimary: (courseId: string, offeringId: string) => void;
  onAddFallback: (courseId: string, offeringId: string) => void;
  onRemoveFallback: (courseId: string, offeringId: string) => void;
  onReorderAlternatives: (courseId: string, ids: string[]) => void;
  onReorderCourses: (ids: string[]) => void | boolean | Promise<void | boolean>;
  onPreviewSuggestedSchedule?: (plannedIds: string[]) => Promise<CourseEligibilityResult[]>;
  onApplySuggestedSchedule?: (ids: string[], previewRows?: CourseEligibilityResult[]) => Promise<boolean>;
  academicMaxUnits?: number | null;
  planBusy?: boolean;
  planSaving?: boolean;
  analysisRefreshing?: boolean;
  onRefreshAnalysis?: () => void;
  showStandaloneStages?: boolean;
  preferenceView?: 'combined' | 'teachers' | 'queue';
}

export function moveAlternative(list: readonly string[], id: string, direction: -1 | 1): string[] {
  const result = [...new Set(list)];
  const i = result.indexOf(id);
  const target = i + direction;
  if (i < 0 || target < 0 || target >= result.length) return result;
  [result[i], result[target]] = [result[target], result[i]];
  return result;
}

/** Guided and standalone views share the same saved choices and priority order. */
export const CourseRegistrationFlow: React.FC<Props> = ({
  stage, onStage, curriculumId, profile, evaluations, recommendations, wishlistCourseIds,
  selectedOfferingIds, coursePriorities, offeringPriorities, onSaveWishlist, onPrimary,
  onAddFallback, onRemoveFallback, onReorderAlternatives, onReorderCourses, onPreviewSuggestedSchedule, onApplySuggestedSchedule, academicMaxUnits, planBusy = false, planSaving = false,
  analysisRefreshing, onRefreshAnalysis, showStandaloneStages = true, preferenceView = 'combined',
}) => {
  const [savingSelection, setSavingSelection] = useState(false);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [focusCourseAfterStage,setFocusCourseAfterStage]=useState<string|null>(null);
  const [searchByCourse,setSearchByCourse]=useState<Record<string,{query:string;filter:TeacherChoiceFilter}>>({});
  const setSearchState=({courseId,query,filter}:{courseId:string;query:string;filter:TeacherChoiceFilter})=>setSearchByCourse(old=>({...old,[courseId]:{query,filter}}));
  const inventory=useMemo(()=>teacherReportInventory(evaluations),[evaluations]);
  const reportRows=inventory.uniqueRows;
  const reviewTeacher=useMemo(()=>createTeacherChoiceReviewer(selectedOfferingIds,evaluations),[selectedOfferingIds,evaluations]);
  const saving = savingSelection || planSaving;
  // Verification failures still lock actions but are not an active save.
  const busy = saving || planBusy || Boolean(analysisRefreshing);
  const courseHeaders = useRef(new Map<string, HTMLButtonElement>());
  // The card can move and its focused action can become disabled during save.
  function preserveTeacherActionFocus(event: React.MouseEvent<HTMLButtonElement>, courseId: string) {
    if (event.detail === 0) courseHeaders.current.get(courseId)?.focus();
  }
  const courseNames = new Map(recommendations.map(course => [course.courseId, course.courseName]));
  for (const row of evaluations) if (row.courseName) courseNames.set(row.courseId, row.courseName);
  function reviewCourse(courseId: string) {
    const header = courseHeaders.current.get(courseId);
    if (!header) return;
    setExpandedCourseId(courseId);
    header.focus();
  }
  useEffect(()=>{
    if(!focusCourseAfterStage||stage!=='preferences'||preferenceView==='queue')return;
    const header=courseHeaders.current.get(focusCourseAfterStage);
    if(!header)return;
    header.scrollIntoView({block:'nearest',behavior:'instant'});
    header.focus({preventScroll:true});
    setFocusCourseAfterStage(null);
  },[focusCourseAfterStage,stage,preferenceView]);
  const savedGroups=useMemo(()=>selectedGroupsByCourse(selectedOfferingIds,reportRows),[selectedOfferingIds,reportRows]);
  const courseGroups = useMemo(()=>orderedChosenCourses(wishlistCourseIds, coursePriorities).map(courseId => {
    const offerings = reportRows.filter(item => item.courseId === courseId);
    const groups=savedGroups.get(courseId)??[];
    const primary=groups.length===1?groups[0]:null;
    const ambiguous=groups.length>1;
    const availableIds = new Set(offerings.map(item => item.offeringId));
    const storedAlternatives=[...new Set(offeringPriorities[courseId]||[])].filter(id=>id!==primary?.offeringId);
    const alternativeIds=ambiguous?[]:storedAlternatives.filter(id=>availableIds.has(id));
    const unreportedAlternatives=storedAlternatives.filter(id=>!availableIds.has(id));
    return { courseId, offerings, primary, alternativeIds, storedAlternatives, unreportedAlternatives, ambiguous };
  }),[wishlistCourseIds,coursePriorities,reportRows,savedGroups,offeringPriorities]);
  const unlisted = evaluations.filter(item => selectedOfferingIds.includes(item.offeringId) &&
    !wishlistCourseIds.includes(item.courseId));
  // Prefer a course the student can act on now, while preserving the saved
  // ordering and any course they explicitly chose to open or close.
  const pendingCourses = courseGroups.filter(course => !course.primary || !canPrioritizeOffering(course.primary));
  const firstPendingId = pendingCourses.find(course => course.offerings.some(canPrioritizeOffering))?.courseId
    ?? pendingCourses[0]?.courseId ?? courseGroups[0]?.courseId;
  const openCourseId = expandedCourseId === null ? firstPendingId : expandedCourseId;
  const coverage = currentPrimaryCoverage(wishlistCourseIds,selectedOfferingIds,reportRows);
  const duplicateSaved=selectedOfferingIds.some(id=>inventory.duplicateIds.has(id));
  const noSelectable = courseGroups.filter(course=>!course.offerings.some(canPrioritizeOffering)).length;
  const nextActionable = pendingCourses.find(course=>course.offerings.some(canPrioritizeOffering));

  return <section dir="rtl" aria-label="انتخاب درس و صف ثبت یکپارچه" className="dc-registration-flow space-y-4">
    <header className="dc-flow-heading rounded-[1.6rem] p-4 sm:p-6">
      <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-black text-fuchsia-800 dark:bg-slate-900 dark:text-fuchsia-200">
        <Sparkles size={15} aria-hidden="true"/> انتخاب واحد، بدون سردرگمی
      </span>
      <h2 className="mt-3 text-xl font-black leading-9 text-slate-950 dark:text-white sm:text-2xl">
        {stage === 'courses' || preferenceView === 'combined' ? 'اول درس‌ها؛ بعد استادها و صف ثبت' :
          preferenceView === 'teachers' ? 'استاد و ساعت کلاس' : 'صف ثبت دستی در معیار'}
      </h2>
      <p className="mt-1 text-xs leading-7 text-slate-700 dark:text-slate-200">
        {stage === 'courses' || preferenceView === 'combined'
          ? 'درس‌های دلخواهت را انتخاب کن؛ سپس استاد اول و گروه‌های جایگزین را از همین فهرست تعیین کن.'
          : preferenceView === 'teachers' ? 'برای همان درس‌ها یک گروه اول و در صورت نیاز گروه‌های جایگزین انتخاب کن.'
            : 'کدهای همین برنامه را برای ثبت دستی آماده کن. اگر همنیازی لازم باشد، در صف جلوتر می‌آید.'}
      </p>
    </header>
    {showStandaloneStages && <div className="grid grid-cols-2 gap-2" role="group" aria-label="مراحل انتخاب واحد">
      <button type="button" aria-current={stage === 'courses' ? 'step' : undefined} disabled={busy} onClick={() => onStage('courses')}
        className={'dc-flow-stage min-h-20 rounded-2xl p-3 text-right ' + (stage === 'courses' ? 'dc-flow-active' : '')}>
        <span className="block text-xs font-black">۱. انتخاب درس‌ها</span>
        <span className="mt-1 block text-[11px] leading-5">هنوز استاد انتخاب نکن</span>
      </button>
      <button type="button" aria-current={stage === 'preferences' ? 'step' : undefined}
        disabled={busy || !wishlistCourseIds.length} onClick={event => onStage('preferences', event.detail === 0)}
        className={'dc-flow-stage min-h-20 rounded-2xl p-3 text-right disabled:opacity-50 ' + (stage === 'preferences' ? 'dc-flow-active' : '')}>
        <span className="block text-xs font-black">۲. استاد و صف ثبت</span>
        <span className="mt-1 block text-[11px] leading-5">اولویت اول + جایگزین‌ها</span>
      </button>
    </div>}
    {stage === 'courses' ? <>
      <StudentWishlistBuilder key={studentCatalogContextKey(profile,curriculumId)} curriculumId={curriculumId} wishlistCourseIds={wishlistCourseIds}
        evaluations={evaluations} recommendations={recommendations} onSave={onSaveWishlist}
        onSavingChange={setSavingSelection} locked={planBusy} academicMaxUnits={academicMaxUnits} analysisRefreshing={analysisRefreshing} courseFirst/>
      <div className="dc-flow-next sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 sm:static">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
          {wishlistCourseIds.length.toLocaleString('fa-IR')} درس انتخاب شده
        </span>
        <button type="button" disabled={busy || !wishlistCourseIds.length} onClick={event => onStage('preferences', event.detail === 0)}
          className="dc-flow-next-button inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-black text-white disabled:opacity-50">
          مرحله بعد: اولویت استاد <ArrowLeft size={16} aria-hidden="true"/>
        </button>
      </div>
    </> : <div className="space-y-4">
      {preferenceView !== 'queue' && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
          {analysisRefreshing?'در حال بررسی مجدد گروه‌ها؛ آمادگی استاد اول هنوز تأیید نشده است.':<>{coverage.ready.toLocaleString('fa-IR')} از {courseGroups.length.toLocaleString('fa-IR')} درس دارای استاد اولِ مجاز؛ کارت‌ها به‌ترتیب اولویت دلخواه تو هستند.</>}
        </p>
        <button type="button" disabled={busy} onClick={() => onStage('courses')}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-fuchsia-300 bg-white px-3 text-xs font-bold text-fuchsia-800 dark:border-fuchsia-800 dark:bg-slate-900 dark:text-fuchsia-200">
          <ArrowRight size={16}/> ویرایش درس‌ها
        </button>
      </div>
      <section aria-label="آمادگی انتخاب استاد" className="dc-course-panel rounded-2xl border p-3 sm:p-4">
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {[{label:'استاد اول مجاز',count:coverage.ready,tone:'aqua'},{label:'نیازمند تعیین استاد',count:coverage.pending,tone:'blue'},{label:'بدون گروه مجاز فعلی',count:noSelectable,tone:'amber'}].map(item=><div key={item.label} data-tone={item.tone} className="dc-course-metric rounded-xl p-2.5"><strong className="block text-lg tabular-nums">{analysisRefreshing?'—':item.count.toLocaleString('fa-IR')}</strong><span>{item.label}</span></div>)}
        </div>
        <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">آمادگی استاد اول به معنی تأیید نهایی برنامه یا ثبت در معیار نیست. درس‌های بدون گروه مجاز ممکن است در شمار درس‌های نیازمند تعیین استاد هم باشند.</p>
        {!analysisRefreshing&&nextActionable && <button type="button" onClick={()=>reviewCourse(nextActionable.courseId)} className="dc-secondary-action mt-2 min-h-11 rounded-xl px-3 text-xs font-bold">بررسی درس بعدی نیازمند استاد</button>}
      </section>
      {analysisRefreshing&&<p role="status" className="dc-teacher-freshness rounded-xl border p-3 text-xs leading-6">تحلیل قبلی در حال به‌روزرسانی است. انتخاب‌ها حفظ شده‌اند؛ تا دریافت نتیجه، تغییر گروه و تأیید آمادگی ممکن نیست.</p>}
      {inventory.duplicateIds.size>0&&<p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">گزارش گروه‌های تکراری دارد؛ گروه‌های مبهم برای انتخاب نمایش داده نمی‌شوند. {duplicateSaved?'برخی گروه‌های ذخیره‌شده نیز نیازمند بررسی‌اند. ':''}هیچ انتخابی حذف نشده است.</p>}
      {saving && <p role="status" aria-live="polite" className="rounded-xl bg-sky-50 p-3 text-xs text-sky-900 dark:bg-sky-950 dark:text-sky-200">در حال ذخیرهٔ تغییرات…</p>}
      {unlisted.length > 0 && <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        گروه‌هایی از برنامهٔ قبلی خارج از درس‌های منتخب جدید وجود دارد. برای جلوگیری از حذف ناخواسته، باقی مانده‌اند؛ قبل از ثبت آن‌ها را بررسی کن.
      </p>}
      <div className="space-y-3" aria-label="استادهای اولویت‌دار">
        {courseGroups.map(({ courseId, offerings, primary, alternativeIds, storedAlternatives, unreportedAlternatives, ambiguous }, index) => {
          const ordered = [
            ...(primary ? [primary] : []),
            ...alternativeIds.map(id => offerings.find(item => item.offeringId === id))
              .filter((item): item is CourseEligibilityResult => Boolean(item)),
            ...offerings.filter(item => item.offeringId !== primary?.offeringId && !alternativeIds.includes(item.offeringId)),
          ];
          const expanded = openCourseId === courseId;
          const query=searchByCourse[courseId]?.query??'';
          const storedFilter=searchByCourse[courseId]?.filter??'all';
          const filter=analysisRefreshing?'all':storedFilter;
          const choices=expanded?ordered.map(item=>({item,review:reviewTeacher(item)})):[];
          const retainedIds=[...offerings.filter(item=>selectedOfferingIds.includes(item.offeringId)).map(item=>item.offeringId),...alternativeIds];
          const visibleChoices=filterTeacherChoices(choices,retainedIds,query,filter);
          return <article key={courseId} data-teacher-course={courseId} className="dc-flow-course overflow-hidden rounded-[1.3rem]">
            <button type="button" aria-expanded={expanded} aria-controls={'course-teachers-' + courseId}
              ref={node => { if (node) courseHeaders.current.set(courseId, node); else courseHeaders.current.delete(courseId); }}
              onClick={() => setExpandedCourseId(expanded ? '__all_closed__' : courseId)}
              className="flex min-h-14 w-full flex-wrap items-center justify-between gap-2 px-3 py-3 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="dc-flow-index grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-black">
                  {(index + 1).toLocaleString('fa-IR')}
                </span>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">{courseNames.get(courseId) || 'درس ' + (index + 1).toLocaleString('fa-IR') + ' از فهرست'}</h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-300">{analysisRefreshing?'گزارش قبلی':offerings.length.toLocaleString('fa-IR')+' گروه ارائه‌شده'}</span>
                </div>
              </div>
              <span className="flex items-center gap-2">
                {analysisRefreshing?<span className="text-[11px] font-bold">در حال بررسی</span>:primary && canPrioritizeOffering(primary) ? <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={15} className="ml-1 inline"/>{primary.instructor || 'استاد اول مشخص است'}</span>
                  : <span className="text-[11px] font-bold text-amber-800 dark:text-amber-200">{ambiguous ? 'چند گروه ذخیره شده؛ گروه اول را مشخص کن' : primary ? 'استاد اول قبلی فعلاً مجاز نیست؛ جایگزین انتخاب کن' : 'استاد اول مشخص نیست'}</span>}
                <ChevronDown aria-hidden="true" className={'h-4 w-4 text-slate-500 transition-transform ' + (expanded ? 'rotate-180' : '')}/>
              </span>
            </button>
            <div id={'course-teachers-' + courseId} hidden={!expanded} className="space-y-3 border-t border-slate-100 p-3 dark:border-slate-700 sm:p-4">
              {ambiguous&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">چند گروه برای این درس ذخیره شده است؛ هیچ‌کدام استاد اول فرض نمی‌شوند. یکی از گروه‌های مجاز را صریحاً انتخاب کن.</p>}
              {expanded&&unreportedAlternatives.length>0&&<section aria-label="اولویت‌های بدون اطلاعات فعلی" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                <p role="status">اطلاعات بعضی اولویت‌های ذخیره‌شده در گزارش فعلی نیست. با جابه‌جایی گروه‌های دیگر حذف نمی‌شوند.</p>
                <ul className="space-y-1">
                  {unreportedAlternatives.map(id=><li key={id} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0"><span>اولویت ذخیره‌شدهٔ {(storedAlternatives.indexOf(id)+2).toLocaleString('fa-IR')}</span><bdi dir="ltr" className="block break-all text-[11px]"> {id}</bdi></div>
                    {selectedOfferingIds.includes(id)?<span>در برنامه ذخیره شده؛ از برنامه بررسی کن.</span>:<button type="button" disabled={busy||ambiguous} aria-label={'حذف اولویت بدون اطلاعات '+id} className="dc-secondary-action min-h-11 rounded-lg px-3 font-bold" onClick={()=>{courseHeaders.current.get(courseId)?.focus();onRemoveFallback(courseId,id);}}>حذف این جایگزین</button>}
                  </li>)}
                </ul>
                {onRefreshAnalysis&&<button type="button" disabled={busy||analysisRefreshing} className="min-h-11 rounded-lg border border-current px-3 font-bold" onClick={onRefreshAnalysis}>دریافت دوباره تحلیل گروه‌ها</button>}
              </section>}
              {expanded&&offerings.length>0&&<div className="space-y-2">
                <label className="block space-y-1 text-xs font-bold"><span>جست‌وجوی استاد یا شماره گروه</span><span className="dc-course-search flex min-h-11 items-center gap-2 rounded-xl border px-3"><Search size={16} aria-hidden="true"/><input type="search" aria-label="جست‌وجوی استاد یا شماره گروه" placeholder="نام استاد، گروه یا روز کلاس" value={query} onChange={event=>setSearchState({courseId,query:event.target.value,filter})} className="min-w-0 flex-1 bg-transparent text-sm outline-none"/></span></label>
                <div role="group" aria-label="فیلتر گروه‌های استاد" className="flex flex-wrap gap-2">{([{id:'all',label:'همه گروه‌ها'},{id:'eligible',label:'گروه‌های مجاز'},{id:'review',label:'نیازمند بررسی'}] as const).map(option=><button type="button" key={option.id} aria-pressed={filter===option.id} disabled={Boolean(analysisRefreshing)&&option.id!=='all'} onClick={()=>setSearchState({courseId,query,filter:option.id})} className="dc-teacher-filter min-h-11 rounded-xl border px-3 text-xs font-bold">{option.label}</button>)}</div>
                <div className="flex flex-wrap items-center justify-between gap-2"><p role="status" className="text-xs leading-6 text-slate-600 dark:text-slate-300">{visibleChoices.length.toLocaleString('fa-IR')} از {offerings.length.toLocaleString('fa-IR')} گروه · اولویت‌های ذخیره‌شده همیشه نمایش داده می‌شوند.</p>{(query||filter!=='all')&&<button type="button" onClick={()=>setSearchState({courseId,query:'',filter:'all'})} className="dc-secondary-action min-h-11 px-3 text-xs">پاک‌کردن فیلتر</button>}</div>
              </div>}
              {expanded && visibleChoices.map(({item,review}) => {
                const isPrimary = item.offeringId === primary?.offeringId;
                const isAmbiguousSaved=ambiguous&&selectedOfferingIds.includes(item.offeringId);
                const altRank = alternativeIds.indexOf(item.offeringId);
                const isAlt = altRank >= 0;
                const rank = isPrimary ? 1 : isAlt ? storedAlternatives.indexOf(item.offeringId) + 2 : null;
                return <div key={item.offeringId}
                  data-teacher-offering={item.offeringId} data-choice-state={isPrimary?'primary':isAlt?'alternative':isAmbiguousSaved?'saved-ambiguous':'candidate'} className={'dc-flow-choice dc-teacher-card grid min-w-0 gap-3 rounded-2xl p-3 sm:p-4 ' +
                    (isPrimary ? 'dc-flow-primary' : isAlt ? 'dc-flow-alternative' : '')}>
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[11px] font-black text-indigo-700 dark:bg-slate-800 dark:text-indigo-200">
                      {rank ? rank.toLocaleString('fa-IR') : '–'}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-extrabold leading-7 text-slate-900 dark:text-white">
                        {item.instructor || 'استاد نامشخص'} · گروه <bdi>{item.groupCode || '؟'}</bdi>
                      </p>
                      {isAmbiguousSaved&&<p className="text-xs font-bold text-amber-900 dark:text-amber-200">گروه ذخیره‌شده؛ اولویت اول تأیید نشده</p>}
                      <div className="mt-1 flex flex-wrap gap-1.5 text-xs leading-6">
                       <span className="dc-teacher-fact inline-flex flex-wrap items-center gap-1.5 rounded-lg px-2 py-1"><Clock size={15} aria-hidden="true"/> {item.dayOfWeek || 'روز نامشخص'} · <bdi dir="ltr">{item.startTime || '--'}–{item.endTime || '--'}</bdi></span>
                       <span className="dc-teacher-fact inline-flex flex-wrap items-center gap-1.5 rounded-lg px-2 py-1"><CalendarDays size={15} aria-hidden="true"/> امتحان: <bdi>{item.examDate || 'اعلام نشده'}</bdi></span>
                      </div>
                      {!analysisRefreshing&&review.warnings.length>0 && <ul aria-label="هشدارهای زمانی این گروه" className="mt-1 space-y-1 text-xs leading-6 text-amber-900 dark:text-amber-200">
                        {review.warnings.map(warning=><li key={warning.offeringId+':'+warning.kind}>{warning.kind==='CLASS'?'تداخل کلاس':warning.kind==='EXAM'?'تداخل قطعی امتحان':'امتحان هم‌روز، نیازمند بررسی زمان'} با {warning.courseName || 'درس دیگر برنامه'}</li>)}
                      </ul>}
                      {!analysisRefreshing&&review.incomplete && <p className="text-xs leading-6 text-amber-800 dark:text-amber-200">اطلاعات زمانی یا گروه‌های ذخیره‌شده برای بررسی کامل کافی نیست.</p>}
                      {!analysisRefreshing&&!review.incomplete&&!review.warnings.length&&<p className="text-xs leading-6 text-slate-600 dark:text-slate-300">در داده‌های زمانی فعلی تداخل شناسایی نشد؛ تأیید رسمی نیست.</p>}
                      {!analysisRefreshing&&!canPrioritizeOffering(item) && <p className="text-[11px] text-rose-700 dark:text-rose-300">
                        {item.primaryReason || 'شرایط اخذ این گروه تأیید نشده است'}
                      </p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {!isPrimary && canPrioritizeOffering(item) && <button type="button" disabled={busy} onClick={() => onPrimary(courseId, item.offeringId)}
                      className="dc-primary-action min-h-11 rounded-xl px-3 text-xs font-bold">استاد اول</button>}
                    {!isPrimary && !isAlt && primary && canPrioritizeOffering(item) &&
                      <button type="button" disabled={busy} onClick={() => onAddFallback(courseId, item.offeringId)}
                        className="min-h-11 rounded-lg border border-amber-400 bg-amber-50 px-2 text-[11px] font-black text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">+ جایگزین</button>}
                    {isAlt && <>
                      <button type="button" disabled={busy || altRank === 0} aria-label={'اولویت بالاتر ' + (item.instructor||'استاد نامشخص') + '، گروه ' + (item.groupCode||'نامشخص')}
                        onClick={event => {
                          preserveTeacherActionFocus(event, courseId);
                          onReorderAlternatives(courseId, [
                            ...(primary ? [primary.offeringId] : []), ...moveAlternative(alternativeIds, item.offeringId, -1)
                          ]);
                        }} className="grid min-h-11 min-w-11 place-items-center rounded-lg disabled:opacity-30"><ArrowUp size={16}/></button>
                      <button type="button" disabled={busy || altRank === alternativeIds.length - 1}
                        aria-label={'اولویت پایین‌تر ' + (item.instructor||'استاد نامشخص') + '، گروه ' + (item.groupCode||'نامشخص')} onClick={event => {
                          preserveTeacherActionFocus(event, courseId);
                          onReorderAlternatives(courseId, [
                            ...(primary ? [primary.offeringId] : []), ...moveAlternative(alternativeIds, item.offeringId, 1)
                          ]);
                        }} className="grid min-h-11 min-w-11 place-items-center rounded-lg disabled:opacity-30"><ArrowDown size={16}/></button>
                      <button type="button" disabled={busy} onClick={event => {
                        preserveTeacherActionFocus(event, courseId);
                        onRemoveFallback(courseId, item.offeringId);
                      }}
                        className="min-h-11 px-2 text-[11px] font-black text-rose-700 dark:text-rose-300">حذف</button>
                    </>}
                    {isPrimary && <span className="text-[11px] font-black text-emerald-800 dark:text-emerald-200">اولویت ۱</span>}
                  </div>
                </div>;
              })}
              {expanded&&offerings.length>0&&!visibleChoices.length&&<p className="rounded-xl border p-3 text-xs leading-6">گروهی مطابق جست‌وجو و فیلتر فعلی پیدا نشد.</p>}
              {expanded && !offerings.length && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                {analysisRefreshing?'در انتظار گزارش جدید گروه‌ها.':'برای این درس گروه قابل بررسی در گزارش فعلی پیدا نشد. خود درس از فهرست حذف نشده است.'}
              </p>}
            </div>
          </article>;
        })}
      </div>
      {onApplySuggestedSchedule && <SmartScheduleBuilder chosenCourseIds={wishlistCourseIds} coursePriorities={coursePriorities}
        evaluations={reportRows} offeringPriorities={offeringPriorities} selectedOfferingIds={selectedOfferingIds} busy={busy||inventory.duplicateIds.size>0}
        analysisRefreshing={analysisRefreshing} reportAmbiguous={inventory.duplicateIds.size>0}
        academicMaxUnits={academicMaxUnits} onPreview={onPreviewSuggestedSchedule} onApply={onApplySuggestedSchedule}
        courseNames={courseNames} onReviewCourse={reviewCourse}/>}
      </>}
      {preferenceView !== 'teachers' && <>
      {preferenceView === 'combined' && <div className="dc-flow-queue-heading flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-black text-indigo-950 dark:text-indigo-100">
        <Zap className="h-5 w-5 text-indigo-600 dark:text-indigo-300"/> همان اولویت‌ها در صف آمادهٔ ثبت
      </div>}
      <RegistrationLaunchpad evaluations={evaluations} selectedOfferingIds={selectedOfferingIds}
        offeringPriorities={offeringPriorities} coursePriorities={coursePriorities} profile={profile}
        chosenCourseIds={wishlistCourseIds} planBusy={busy||inventory.duplicateIds.size>0}
        analysisRefreshing={analysisRefreshing} onRefreshAnalysis={onRefreshAnalysis}
        onSelectPrimaryOffering={onPrimary}
        curriculumId={curriculumId} onEditPriorities={() => onStage('courses')}
        onResolvePrimary={(courseId,keyboard)=>{setExpandedCourseId(courseId);if(keyboard)setFocusCourseAfterStage(courseId);onStage('preferences',keyboard);}}
        onReorderCourses={onReorderCourses} />
      </>}
    </div>}
  </section>;
};
