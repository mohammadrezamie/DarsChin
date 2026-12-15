import React, { useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, Sparkles } from 'lucide-react';
import type { CourseEligibilityResult } from '../types';
import { savedScheduleReview, suggestSmartSchedules, type PresenceDays, type ScheduleCriterion } from '../domain/smart-schedule';
import { orderedChosenCourses } from '../domain/student-flow-stage';

interface Props {
  chosenCourseIds: string[];
  coursePriorities: string[];
  selectedOfferingIds: string[];
  evaluations: CourseEligibilityResult[];
  offeringPriorities: Record<string,string[]>;
  busy: boolean;
  analysisRefreshing?: boolean;
  reportAmbiguous?: boolean;
  academicMaxUnits?: number | null;
  courseNames?: ReadonlyMap<string, string>;
  onReviewCourse?: (courseId: string) => void;
  onPreview?: (plannedIds: string[]) => Promise<CourseEligibilityResult[]>;
  onApply: (ids: string[], previewRows?: CourseEligibilityResult[]) => Promise<boolean>;
}
const presenceDayOptions = [1, 2, 3, 4, 5] as const satisfies readonly PresenceDays[];
const maxSupportedDays = presenceDayOptions[presenceDayOptions.length - 1];
const unconfirmedApplyMessage = 'نتیجهٔ ذخیرهٔ این ترکیب تأیید نشد. پیام برنامه را بررسی کن و قبل از تلاش دوباره، از وضعیت برنامه مطمئن شو.';
const retainedEligibilityLabels = {
  ALREADY_PASSED: 'قبلاً پاس شده',
  NOT_IN_CURRICULUM: 'در چارت فعلی نیست',
  NEEDS_REVIEW: 'نیاز به بررسی آموزشی دارد',
} as const;

export function smartScheduleEmptyMessage(maxDays: PresenceDays, approximate: boolean): string {
  const result = approximate
    ? 'در جست‌وجوی محدود، ترکیب کاملی پیدا نشد؛ ممکن است گزینه‌های دیگری وجود داشته باشد.'
    : 'با گروه‌های موجود و سقف انتخاب‌شده، ترکیب کاملِ بدون تداخل قطعی پیدا نشد.';
  const next = maxDays < maxSupportedDays
    ? 'سقف روز حضور را افزایش بده یا گروه‌های جایگزین را بررسی کن.'
    : 'سقف روز حضور روی بیشترین مقدار است؛ گروه‌های جایگزین یا فهرست درس‌ها را بررسی کن.';
  return result + ' ' + next;
}

/** A suggestion is a local preview until the student explicitly confirms it. */
export const SmartScheduleBuilder: React.FC<Props> = ({
  chosenCourseIds,coursePriorities,selectedOfferingIds,evaluations,offeringPriorities,busy: parentBusy,analysisRefreshing=false,reportAmbiguous=false,academicMaxUnits,onPreview,onApply,courseNames,onReviewCourse,
}) => {
  const attendanceScopeId = useId();
  const freshnessId = `${attendanceScopeId}-analysis-freshness`;
  const busy=parentBusy||analysisRefreshing||reportAmbiguous;
  const [maxDays,setMaxDays]=useState<PresenceDays>(3);
  const [criterion,setCriterion]=useState<ScheduleCriterion>('fewest-days');
  const [applying,setApplying]=useState(false);
  const wishlistScope=JSON.stringify(chosenCourseIds);
  const scope=JSON.stringify([chosenCourseIds,selectedOfferingIds]);
  const snapshot=useMemo(()=>({scope,evaluations}),[scope,evaluations]);
  type ApplyFeedback = { kind: 'saved' } | { kind: 'unconfirmed'; snapshot: typeof snapshot };
  const [feedback,setFeedback]=useState<ApplyFeedback|null>(null);
  const applyMessage = feedback?.kind === 'saved'
    ? 'ترکیب پیشنهادی با بررسی سرور در برنامه ذخیره شد.'
    : feedback?.kind === 'unconfirmed' && feedback.snapshot === snapshot ? unconfirmedApplyMessage : '';
  type ServerGeneration={snapshot:typeof snapshot}&(
    | {kind:'pending'|'failed'}
    | {kind:'confirmed';rows:CourseEligibilityResult[]}
  );
  type Generation=ServerGeneration|{kind:'local';wishlistScope:string};
  const [generation,setGeneration]=useState<Generation|null>(null);
  const inFlight=useRef<typeof snapshot|null>(null);
  const confirmedPreview=useMemo(()=>{
    if(!onPreview||chosenCourseIds.length<2)return null;
    const chosen=new Set(chosenCourseIds);
    const byId=new Map(evaluations.map(row=>[row.offeringId,row]));
    if(selectedOfferingIds.some(id=>!byId.has(id)))return null; // An incomplete saved plan is not safe to preview.
    const selectable=new Set(evaluations.filter(row=>row.overallStatus==='AVAILABLE'&&row.canSelect&&row.isEligible).map(row=>row.courseId));
    if(!evaluations.some(row=>{
      if(!chosen.has(row.courseId)||selectable.has(row.courseId))return false;
      // The server can permit a reported prerequisite concurrently with a
      // confirmed failed attempt. Never infer that exception from client text.
      const dependencies=row.overallStatus==='BLOCKED_COREQUISITE' ? row.missingCorequisites
        : row.overallStatus==='BLOCKED_PREREQUISITE' ? row.missingPrerequisites : [];
      return dependencies?.some(dependency=>chosen.has(dependency.id)&&dependency.id!==row.courseId);
    }))return null;
    // The suggestion replaces chosen courses and retains known saved groups outside the wishlist.
    return [...new Set([...chosenCourseIds,...selectedOfferingIds.filter(id=>!chosen.has(byId.get(id)!.courseId))])];
  },[onPreview,chosenCourseIds,selectedOfferingIds,evaluations]);
  const currentGeneration=generation?.kind==='local'
    ? generation.wishlistScope===wishlistScope?generation:null
    : generation?.snapshot===snapshot?generation:null;
  const checking=currentGeneration?.kind==='pending';
  const previewRows=currentGeneration?.kind==='confirmed'?currentGeneration.rows:null;
  // Keep the mounted workspace and its local controls during refresh, but
  // never derive proposals from a report with ambiguous group identities.
  const scheduleRows=reportAmbiguous?null:currentGeneration?.kind==='local'&&!confirmedPreview?evaluations:previewRows;
  const results=useMemo(()=>scheduleRows?suggestSmartSchedules({
    chosenCourseIds,coursePriorities,selectedOfferingIds,evaluations:scheduleRows,offeringPriorities,maxDays,criterion,academicMaxUnits,
  }):null,[chosenCourseIds,coursePriorities,selectedOfferingIds,scheduleRows,offeringPriorities,maxDays,criterion,academicMaxUnits]);

  const savedReview = useMemo(() => savedScheduleReview(selectedOfferingIds, evaluations, chosenCourseIds),
    [selectedOfferingIds, evaluations, chosenCourseIds]);
  const retainedReviewId = `${attendanceScopeId}-kept-plan-groups`;
  const retainedTimeReviewId = `${attendanceScopeId}-kept-time-review`;
  const formatGroup = (row: CourseEligibilityResult) =>
    [row.groupCode && `گروه ${row.groupCode}`, row.instructor].filter(Boolean).join('، ') || 'نام گروه ثبت نشده';
  const orderedCourses = orderedChosenCourses(chosenCourseIds, coursePriorities);
  function courseLabel(id: string) {
    return courseNames?.get(id) || evaluations.find(item => item.courseId === id)?.courseName ||
      'درس ' + (orderedCourses.indexOf(id) + 1).toLocaleString('fa-IR') + ' از فهرست';
  }
  function blockerList(ids: string[]) {
    return <ul className="list-disc ps-4">{ids.map(id => (
      <li key={id}>{onReviewCourse ? (
        <button type="button" disabled={busy || applying} aria-label={'بررسی گروه‌ها: ' + courseLabel(id)}
          className="min-h-11 text-start font-bold underline underline-offset-2" onClick={() => onReviewCourse(id)}>
          {courseLabel(id)}
        </button>
      ) : courseLabel(id)}</li>
    ))}</ul>;
  }

  async function generate(){
    if(!chosenCourseIds.length||busy||applying||inFlight.current===snapshot)return;
    setFeedback(null);
    if(!confirmedPreview||!onPreview){setGeneration({wishlistScope,kind:'local'});return;}
    inFlight.current=snapshot;
    const pending:ServerGeneration={snapshot,kind:'pending'};
    setGeneration(pending);
    // A previous academic snapshot must neither reveal results nor replace a newer request.
    const settle=(result:ServerGeneration)=>setGeneration(current=>current===pending?result:current);
    try {
      const rows=await onPreview(confirmedPreview);
      settle({snapshot,kind:'confirmed',rows});
    }catch{
      settle({snapshot,kind:'failed'});
    }finally{
      if(inFlight.current===snapshot)inFlight.current=null;
    }
  }

  const apply=async(ids:string[])=>{
    if(busy||applying||checking||!scheduleRows)return;
    setFeedback(null);setApplying(true);
    try {
      const ok=await onApply(ids,previewRows??undefined);
      setFeedback(ok?{kind:'saved'}:{kind:'unconfirmed',snapshot});
    } catch {setFeedback({kind:'unconfirmed',snapshot});}
    finally {setApplying(false);}
  };
  return <section dir="rtl" aria-label="ساخت برنامهٔ پیشنهادی" className="dc-workspace-hero rounded-2xl border p-3 sm:p-4" data-tone="violet">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-black text-teal-950 dark:text-teal-100">
          <Sparkles className="h-5 w-5"/> ساخت خودکار برنامهٔ پیشنهادی
        </h3>
        <p className="mt-1 text-xs leading-6 text-slate-700 dark:text-slate-300">
          ترکیب کامل درس‌های انتخابی را با حداقل روز حضور، فاصلهٔ کلاس و اولویت استاد خودت بررسی کن؛ بدون تداخل قطعی.
        </p>
      </div>
      <span className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-teal-900 dark:bg-slate-900 dark:text-teal-200">بدون ثبت خودکار دانشگاه</span>
    </div>
    {(analysisRefreshing||reportAmbiguous)&&<p id={freshnessId} role="status" className="mt-3 rounded-xl border border-amber-300 p-3 text-xs leading-6 text-amber-950 dark:border-amber-800 dark:text-amber-200">
      {reportAmbiguous?'گزارش گروه‌ها مبهم است؛ تا دریافت گزارش معتبر، پیشنهاد و تغییر برنامه متوقف است.':'تحلیل برنامه در حال به‌روزرسانی است؛ نتیجهٔ قبلی موقت و قابل اعمال نیست. انتخاب‌های ذخیره‌شده و تنظیمات این بخش حفظ می‌شوند.'}
    </p>}
    <fieldset className="mt-3 flex flex-wrap gap-1.5" aria-label="حداکثر روز حضور برای درس‌های فهرست" aria-describedby={attendanceScopeId}>
      {presenceDayOptions.map(n=><button key={n} type="button" disabled={busy||applying}
        aria-pressed={maxDays===n} onClick={()=>{setMaxDays(n);setFeedback(null);}}
        className="dc-glass-choice min-h-11 rounded-full border px-3 text-xs font-bold disabled:opacity-50">
        حداکثر {n.toLocaleString('fa-IR')} روز
      </button>)}
    </fieldset>
    <p id={attendanceScopeId} className="mt-1 text-[11px] leading-6 text-slate-600 dark:text-slate-300">
      سقف روز و فاصلهٔ کلاس‌ها فقط برای درس‌های همین فهرست محاسبه می‌شود. گروه‌های ذخیره‌شدهٔ خارج از فهرست در برنامه می‌مانند و ممکن است روزهای حضور بیشتر شود.
    </p>
    <label className="mt-2 grid min-w-0 items-center gap-2 text-xs font-bold text-slate-700 sm:grid-cols-[auto_minmax(0,1fr)] dark:text-slate-200">
      شیوهٔ اولویت‌بندی
      <select value={criterion} disabled={busy||applying}
        onChange={e=>{setCriterion(e.target.value as ScheduleCriterion);setFeedback(null);}}
        className="min-h-11 w-full min-w-0 max-w-full rounded-xl border border-teal-300 bg-white px-3 text-xs text-slate-900 dark:border-teal-800 dark:bg-slate-900 dark:text-white">
        <option value="fewest-days">کمترین روز و فاصلهٔ بین کلاس‌ها</option>
        <option value="my-teachers">اولویت استادهایی که خودم تعیین کردم</option>
      </select>
    </label>
    <p className="mt-2 text-[11px] leading-6 text-slate-600 dark:text-slate-300">
      امتیاز عمومی معتبر استادها هنوز متصل نیست؛ این حالت فقط ترتیب استادهای انتخابی خودت را مبنا می‌گیرد.
      گروه بدون زمان کلاس تأییدشده وارد پیشنهاد قطعی نمی‌شود.
    </p>
    <button type="button" disabled={!chosenCourseIds.length||busy||applying||checking}
      onClick={()=>void generate()}
      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full dc-primary-action px-4 text-xs font-bold disabled:opacity-50">
      <CalendarDays className="h-4 w-4"/> پیشنهاد برنامه‌ها
    </button>
    {checking&&<p role="status" className="mt-2 text-xs">در حال بررسی شرایط آموزشی این ترکیب؛ برنامهٔ ذخیره‌شده تغییر نمی‌کند.</p>}
    {currentGeneration?.kind==='failed'&&<p role="alert" className="mt-2 text-xs text-amber-900 dark:text-amber-200">بررسی شرایط آموزشی انجام نشد. دوباره پیشنهاد برنامه‌ها را بزن؛ هیچ گروهی ذخیره نشده است.</p>}
    {results&&<div className="mt-3 space-y-2" aria-live="polite" data-schedule-freshness={analysisRefreshing?'refreshing':'current'} aria-describedby={analysisRefreshing?freshnessId:undefined}>
      {previewRows&&results.options.length>0&&<p className="text-xs leading-5 text-slate-700 dark:text-slate-200">هم‌نیازها برای همین فهرست بررسی شده‌اند. فقط تأیید ترکیب، گروه‌ها را با بررسی سرور ذخیره می‌کند.</p>}
      {(results.missingCourseIds.length > 0 || results.unverifiedTimeCourseIds.length > 0) && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          <p>تا این درس‌ها بررسی نشوند، پیشنهاد کامل ساخته نمی‌شود. فهرست و برنامهٔ ذخیره‌شده تغییر نکرده‌اند.</p>
          {results.missingCourseIds.length > 0 && <div>
            <p className="font-bold">گروه مجاز در گزارش فعلی پیدا نشد:</p>
            {blockerList(results.missingCourseIds)}
          </div>}
          {results.unverifiedTimeCourseIds.length > 0 && <div>
            <p className="font-bold">گروه مجاز هست، اما زمان معتبر کلاس مشخص نیست:</p>
            {blockerList(results.unverifiedTimeCourseIds)}
          </div>}
        </div>
      )}
      {results.unverifiedSavedOfferingIds.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          {results.unverifiedSavedOfferingIds.length.toLocaleString('fa-IR')} گروه ذخیره‌شده در گزارش فعلی یافت نشد.
          فهرست ارائه‌ها و برنامهٔ ذخیره‌شده را دوباره بررسی کن. هیچ گروهی حذف نشده است.
        </p>
      )}
      {results.ineligibleRetainedOfferings.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          <p>این گروه‌های ذخیره‌شده با وضعیت فعلی قابل نگه‌داشتن در پیشنهاد نیستند:</p>
          <ul className="list-disc ps-4">
            {results.ineligibleRetainedOfferings.map(({ offeringId, courseName, reason }) => (
              <li key={offeringId}>{courseName}: {retainedEligibilityLabels[reason]}</li>
            ))}
          </ul>
          <p>اول برنامهٔ ذخیره‌شده یا اطلاعات آموزشی را بررسی کن. هیچ گروهی خودکار حذف نشده است.</p>
        </div>
      )}
      {results.duplicateRetainedCourseIds.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          در برنامهٔ ذخیره‌شده برای این درس‌ها بیش از یک گروه وجود دارد: {results.duplicateRetainedCourseIds.map(id =>
            evaluations.find(item => item.courseId === id)?.courseName || id).join('، ')}.
          برای هر درس فقط یک گروه را نگه دار یا آن درس را برای جایگزینی به فهرست اضافه کن.
        </p>
      )}
      {results.retainedConflicts.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          <p>گروه‌های ذخیره‌شده‌ای که در برنامه می‌مانند با هم تداخل قطعی دارند. ابتدا آن گروه‌ها را در همین برنامه بررسی کن.</p>
          <ul className="list-disc ps-4">
            {results.retainedConflicts.map(({ kind, offeringIds: [first, second] }) => (
              <li key={JSON.stringify([kind, first, second])}>
                {kind === 'CLASS' ? 'تداخل کلاس' : 'تداخل ساعت امتحان'}: {evaluations.find(item => item.offeringId === first)?.courseName || first}
                {' و '}{evaluations.find(item => item.offeringId === second)?.courseName || second}
              </li>
            ))}
          </ul>
        </div>
      )}
      {results.retainedClashCourseIds.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          همهٔ گروه‌های دارای زمان معتبر برای این درس‌ها با گروه‌هایی که در برنامه می‌مانند تداخل قطعی دارند: {results.retainedClashCourseIds.map(id =>
            evaluations.find(item => item.courseId === id)?.courseName || id).join('، ')}.
          گروه‌های ذخیره‌شده یا فهرست درس‌ها را بررسی کن؛ افزایش سقف روز حضور این تداخل را رفع نمی‌کند.
        </p>
      )}
      {results.creditLimitBlock && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          درس‌های فهرست همراه با گروه‌هایی که در برنامه می‌مانند
          {' '} {results.creditLimitBlock.totalUnits.toLocaleString('fa-IR')} واحد می‌شوند؛
          سقف تأییدشدهٔ این ترم {results.creditLimitBlock.maxUnits.toLocaleString('fa-IR')} واحد است.
          فهرست درس‌ها یا گروه‌های ذخیره‌شده را بازبینی کن. هیچ گروهی حذف نشده است.
        </p>
      )}
      {!results.options.length&&!results.missingCourseIds.length&&!results.unverifiedTimeCourseIds.length&&!results.retainedClashCourseIds.length&&!results.retainedConflicts.length
        &&!results.unverifiedSavedOfferingIds.length&&!results.duplicateRetainedCourseIds.length&&!results.ineligibleRetainedOfferings.length&&!results.creditLimitBlock&&
        <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          {smartScheduleEmptyMessage(maxDays,results.approximate)}
        </p>}
      {results.approximate&&results.options.length>0&&<p className="text-[11px] text-amber-800 dark:text-amber-200">برای سرعت موبایل، جستجو محدود شده؛ ممکن است گزینه‌های دیگری هم وجود داشته باشند.</p>}
      {results.options.length > 0 && results.retainedTimingsToVerify.length > 0 && (
        <div id={retainedTimeReviewId} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          <p>گروه‌های زیر در برنامه می‌مانند، اما زمانشان برای بررسی کامل تداخل کافی نیست.</p>
          <ul className="list-disc ps-4">
            {results.retainedTimingsToVerify.map(item => (
              <li key={item.offeringId}>{item.courseName}: {[
                item.classTime && 'زمان کلاس',
                item.examTime && 'زمان شروع امتحان',
              ].filter(Boolean).join(' و ')} را از منبع رسمی بررسی کن.</li>
            ))}
          </ul>
        </div>
      )}
      {results.options.length > 0 && savedReview.complete && savedReview.retained.length > 0 && (
        <div id={retainedReviewId} className="rounded-xl border border-teal-200 p-3 text-xs leading-6 dark:border-teal-800">
          <p className="font-bold">گروه‌های خارج از فهرست که در برنامه می‌مانند</p>
          <ul className="list-disc ps-4">
            {savedReview.retained.map(row => <li key={row.offeringId}>{row.courseName}، {formatGroup(row)}</li>)}
          </ul>
        </div>
      )}
      {results.options.map((option,index)=>{
        const replacements = savedReview.complete ? option.offerings.flatMap(next => {
          const previous = (savedReview.selectedByCourse.get(next.courseId) ?? [])
            .filter(saved => saved.offeringId !== next.offeringId);
          return previous.length ? [{next,previous}] : [];
        }) : [];
        const changeId = `${attendanceScopeId}-saved-plan-changes-${index}`;
        const wholePlanId = savedReview.complete && savedReview.retained.length
          ? `${attendanceScopeId}-whole-plan-days-${index}` : undefined;
        const examTimeReviewId = option.unverifiedExamOfferingIds.length
          ? `${attendanceScopeId}-exam-time-review-${index}` : undefined;
        const examEndReviewId = option.examEndsToVerify.length
          ? `${attendanceScopeId}-exam-end-review-${index}` : undefined;
        const describedBy = [
          analysisRefreshing?freshnessId:'',
          wholePlanId,
          results.retainedTimingsToVerify.length ? retainedTimeReviewId : '',
          examTimeReviewId,
          examEndReviewId,
          savedReview.complete && savedReview.retained.length ? retainedReviewId : '',
          replacements.length ? changeId : '',
          option.unverifiedExamPairs.length ? `${attendanceScopeId}-exam-review-${index}` : '',
        ].filter(Boolean).join(' ');
        return <article key={option.offeringIds.join('|')}
        className="rounded-xl border border-teal-200 bg-white p-3 dark:border-teal-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs text-slate-950 dark:text-white">گزینه {(index+1).toLocaleString('fa-IR')} · {option.days.length.toLocaleString('fa-IR')} روز حضور برای درس‌های فهرست</strong>
          <span className="text-[11px] text-slate-600 dark:text-slate-300">{option.days.join('، ')} · فاصلهٔ بین کلاس‌های فهرست {option.gapsMinutes.toLocaleString('fa-IR')} دقیقه</span>
        </div>
        {wholePlanId && <p id={wholePlanId} className="mt-2 text-[11px] leading-5 text-slate-700 dark:text-slate-200">
          {option.wholePlanDays
            ? `روزهای کلاس در کل برنامه (با گروه‌های باقی‌مانده): ${option.wholePlanDays.length.toLocaleString('fa-IR')} روز · ${option.wholePlanDays.join('، ')}`
            : 'روزهای کلاس در کل برنامه قابل تأیید نیست؛ زمان یکی از گروه‌های باقی‌مانده کامل نیست.'}
        </p>}
        <ol className="mt-2 space-y-1 text-[11px] leading-6 text-slate-700 dark:text-slate-200">
          {option.offerings.map(o=><li key={o.offeringId}>
            {o.courseName} — {o.instructor||'استاد نامشخص'}، گروه {o.groupCode}، {o.dayOfWeek} {o.startTime} تا {o.endTime}
            {option.unverifiedExamOfferingIds.includes(o.offeringId) && (
              <span className="block font-semibold text-amber-900 dark:text-amber-200">زمان شروع امتحان قابل بررسی نیست.</span>
            )}
          </li>)}
        </ol>
        {replacements.length > 0 && <div id={changeId} className="mt-2 text-[11px] leading-5 text-amber-900 dark:text-amber-200">
          <p className="font-semibold">گروه‌های ذخیره‌شده‌ای که این گزینه جایگزین می‌کند</p>
          <ul className="list-disc ps-4">
            {replacements.map(({next,previous}) => (
              <li key={next.courseId}>{next.courseName}؛ قبلی: {previous.map(formatGroup).join(' / ')}؛ پیشنهادی: {formatGroup(next)}</li>
            ))}
          </ul>
        </div>}
        {examTimeReviewId && (
          <p id={examTimeReviewId} className="mt-2 text-[11px] leading-5 text-amber-900 dark:text-amber-200">
            نبود تداخل امتحان‌های مشخص‌شده تأیید نشده است؛ زمان رسمی آن‌ها را جداگانه بررسی کن.
          </p>
        )}
        {examEndReviewId && (
          <p id={examEndReviewId} className="mt-2 text-[11px] leading-5 text-amber-900 dark:text-amber-200">
            ساعت پایان امتحان این درس‌ها در گزارش مشخص نیست: {option.examEndsToVerify.map(row => row.courseName).join('، ')}. ساعت پایان را از منبع رسمی بررسی کن.
          </p>
        )}
        {option.unverifiedExamPairs.length > 0 && (
          <div id={`${attendanceScopeId}-exam-review-${index}`} className="mt-2 text-[11px] leading-5 text-amber-900 dark:text-amber-200">
            <p className="font-semibold">امتحان‌های هم‌روز نیاز به بررسی دارند.</p>
            <ul className="list-disc ps-4">
              {option.unverifiedExamPairs.map(pair => (
                <li key={JSON.stringify(pair.offeringIds)}>
                  {pair.courseNames.join(' و ')}، <bdi dir="ltr">{pair.date}</bdi>
                </li>
              ))}
            </ul>
            <p>تا زمان شروع و پایان را از منبع رسمی بررسی نکنی، نبود تداخل تأیید نشده است.</p>
          </div>
        )}
        <button type="button" disabled={busy||applying}
          aria-describedby={describedBy || undefined}
          onClick={()=>void apply(option.offeringIds)}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full dc-primary-action px-3 text-xs font-bold disabled:opacity-50">
          <CheckCircle2 className="h-4 w-4"/> اعمال این ترکیب در برنامه من
        </button>
      </article>;})}
    </div>}
    {(applying||applyMessage)&&<p role="status" className="mt-2 rounded-lg bg-white p-2 text-xs font-bold text-teal-900 dark:bg-slate-900 dark:text-teal-100">
      {applying?'در انتظار تأیید سرور برای ذخیرهٔ این ترکیب…':applyMessage}
    </p>}
  </section>;
};
