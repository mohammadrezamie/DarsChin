import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Check, CheckCheck, ClipboardCopy, LockKeyhole, RefreshCw, Zap } from 'lucide-react';
import type { AcademicRule, CourseEligibilityResult, StudentAcademicProfile, StudentPassedCourse } from '../types';
import { apiRequest } from '../utils/api';
import { buildRegistrationQueue, registrationQueueCopyState } from '../domain/registration-queue';
import { activeRegistrationOfferingIds } from '../domain/student-flow-stage';
import type { RegistrationStep } from '../domain/registration-queue';
import { completedRegistrationCourseIds, parseStoredRegistrationTokens, reconcileRegistrationTokens, registrationProgressToken, registrationMarkIdentityKnown } from '../domain/registration-progress';
import { copyTextWithFallback } from '../utils/clipboard';
import { registrationReadiness, registrationRowState, registrationStepCopyable, registrationAlternativeSlots, type RegistrationRowState } from '../domain/registration-readiness';
import {studentCatalogContextKey} from '../domain/student-course-discovery';

interface ChartRules {
  curriculum: { id: string; name: string; version: string };
  prerequisites: AcademicRule[];
  corequisites: AcademicRule[];
}
interface Props {
  evaluations: CourseEligibilityResult[];
  selectedOfferingIds: string[];
  coursePriorities: string[];
  offeringPriorities?: Record<string, string[]>;
  chosenCourseIds?: string[];
  planBusy?: boolean;
  analysisRefreshing?: boolean;
  onRefreshAnalysis?: () => void;
  onSelectPrimaryOffering?: (courseId: string, offeringId: string) => void;
  profile: StudentAcademicProfile | null;
  curriculumId: string | null;
  onEditPriorities: () => void;
  onResolvePrimary?: (courseId:string, keyboard:boolean) => void;
  onReorderCourses: (orderedCourseIds: string[]) => void | boolean | Promise<void | boolean>;
}

const emptyRules:AcademicRule[]=[];
const emptyPassed:StudentPassedCourse[]=[];
const queueCopyMessage: Record<ReturnType<typeof registrationQueueCopyState>, string> = {
  saving: 'تا پایان ذخیرهٔ برنامه، کپی سریع غیرفعال است.',
  empty: 'برای تشکیل صف، اول گروه درس‌ها را در برنامه مشخص کن.',
  partial: 'بعضی درس‌ها هنوز گروه اول یا بررسی کامل ندارند؛ فقط گروه‌های تأییدشدهٔ فعلی برای کپی فعال‌اند.',
  sorting: 'برای کپی سریع، ابتدا چیدمان را تمام کن.',
  checking: 'در حال بررسی امکان کپی سریع…',
  marked: 'همهٔ گروه‌های این صف در همین مرورگر علامت خورده‌اند؛ ثبت را در معیار بررسی کن.',
  manual: 'فعلاً کپی سریع در دسترس نیست؛ قوانین و سوابق را دوباره بررسی کن.',
  unavailable: 'کد آماده‌ای برای درس بعدی نیست؛ جزئیات گروه‌ها و هشدارها را ببین.',
  ready: 'کد درس بعدی قابل کپی است؛ ثبت همچنان دستی است.',
  'verify-catalog': 'کد درس بعدی از کاتالوگ آمده؛ پیش از ثبت، آن را در معیار تطبیق بده.',
};

export const RegistrationLaunchpad: React.FC<Props> = ({
  evaluations,selectedOfferingIds,coursePriorities,offeringPriorities = {},chosenCourseIds,planBusy = false,analysisRefreshing = false,onRefreshAnalysis,onSelectPrimaryOffering,profile,curriculumId,onEditPriorities,onResolvePrimary,onReorderCourses,
}) => {
  const [rules,setRules]=useState<AcademicRule[]>([]);
  const [passed,setPassed]=useState<StudentPassedCourse[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  // A successful fetch authorizes only the exact student, term and chart used
  // for that fetch. Changing profiles must invalidate the previous proof
  // synchronously, before React's effects run.
  const [verifiedContextKey,setVerifiedContextKey]=useState<string|null>(null);
  const [copyNotice,setCopyNotice]=useState<{contextKey:string;message:string}|null>(null);
  const copyRequest=useRef(0);
  const [reordering,setReordering]=useState(false);
  // Default to the student's real task: see a course and copy its code.
  // Reordering is an explicit compact mode, not four permanent row buttons.
  const [sortMode,setSortMode]=useState(false);
  const [statusFilter,setStatusFilter]=useState<'all'|RegistrationRowState>('all');
  const reorderLock=useRef(false);
  // An empty queue during the initial API fetch must not erase previously
  // marked groups before the actual saved plan arrives.
  const hasObservedLoadedQueue=useRef(false);
  const [revision,setRevision]=useState(0);
  const academicContextKey=JSON.stringify([studentCatalogContextKey(profile,curriculumId),revision]);
  // Async clipboard/reorder responses from another account never show on this one.
  const copyState=copyNotice?.contextKey===academicContextKey?copyNotice.message:'';
  const setCopyState=(message:string)=>setCopyNotice({contextKey:academicContextKey,message});
  const progressKey=`darschin-reg-progress-${profile?.userId||'unknown'}-${profile?.currentTermId||'term'}-${curriculumId||'none'}`;
  const [doneTokens,setDoneTokens]=useState<string[]>([]);
  // Wait for hydration of this exact term/chart before persisting; otherwise the
  // initial [] state could overwrite a student's previously checked progress.
  const [progressLoadedKey,setProgressLoadedKey]=useState<string|null>(null);
  useEffect(()=>{
    setSortMode(false);
    setStatusFilter('all');
    hasObservedLoadedQueue.current=false;
  },[profile?.userId,profile?.currentTermId,curriculumId]);
  // Never render completion marks from the previous student's session during
  // the render immediately after switching profiles.
  const progressReady=progressLoadedKey===progressKey;
  const activeDoneTokens=progressReady?doneTokens:[];

  useEffect(()=>{
    try {
      setDoneTokens(parseStoredRegistrationTokens(window.sessionStorage.getItem(progressKey)));
    }catch{setDoneTokens([]);}
    setProgressLoadedKey(progressKey);
  },[progressKey]);
  useEffect(()=>{
    if(progressLoadedKey!==progressKey)return;
    try{window.sessionStorage.setItem(progressKey,JSON.stringify(doneTokens));}catch{/* private browsing */}
  },[doneTokens,progressKey,progressLoadedKey]);

  useEffect(()=>{
    let alive=true;
    setVerifiedContextKey(null);
    setRules([]);setPassed([]);
    if(!curriculumId||!profile?.userId){
      setLoading(false);
      setError('هویت دانشجو یا چارت ورودی مشخص نیست؛ نمایش دستی ممکن است اما کپی سریع تا تعیین آن‌ها فعال نمی‌شود.');
      return ()=>{alive=false;};
    }
    setLoading(true);setError('');
    void Promise.all([
      apiRequest<ChartRules>(`/api/curriculum/${encodeURIComponent(curriculumId)}/full`),
      apiRequest<{passedCourses:StudentPassedCourse[]}>('/api/student/passed-courses'),
    ]).then(([chart,history])=>{
      if(!alive)return;
      if(!chart.success||!history.success||!chart.data||!history.data||
          chart.data.curriculum?.id!==curriculumId||
          !Array.isArray(chart.data.prerequisites)||!Array.isArray(chart.data.corequisites)||
          !Array.isArray(history.data.passedCourses)){
        setError('دریافت قوانین و سوابق کامل نبود؛ کدها نمایش داده می‌شوند، اما کپی سریع تا دریافت اطلاعات غیرفعال است.');
        return;
      }
      setRules([...chart.data.prerequisites,...chart.data.corequisites]);
      setPassed(history.data.passedCourses);
      setVerifiedContextKey(academicContextKey);
    }).catch(()=>{if(alive)setError('ارتباط برای دریافت سوابق یا قوانین برقرار نشد؛ کپی سریع تا بررسی دوباره غیرفعال است.');})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false};
  },[academicContextKey]);

  const activeSelectedIds=activeRegistrationOfferingIds(selectedOfferingIds,evaluations,chosenCourseIds);
  const contextVerified=verifiedContextKey===academicContextKey;
  const currentRules=contextVerified?rules:emptyRules;
  const currentPassed=contextVerified?passed:emptyPassed;
  const queue=useMemo(()=>buildRegistrationQueue({
    evaluations,selectedOfferingIds:activeSelectedIds,preferredCourseIds:coursePriorities,rules:currentRules,passedCourses:currentPassed,
    profile:{majorId:profile?.majorId||'',entryYearId:profile?.entryYearId||'',
      selectedTrackId:profile?.selectedTrackId||null},
  }),[evaluations,selectedOfferingIds,chosenCourseIds,coursePriorities,currentRules,currentPassed,profile?.majorId,profile?.entryYearId,profile?.selectedTrackId]);

  // Do not advertise a safe copy/order while its chart and passed-course data
  // are pending or failed. Raw codes remain visible for manual verification.
  const rulesReady=Boolean(curriculumId)&&Boolean(profile?.userId)&&
    verifiedContextKey===academicContextKey&&!loading&&!error;
  const unverifiedOfferingIds=useMemo(()=>{
    const frequency=new Map<string,number>();
    for(const row of evaluations)frequency.set(row.offeringId,(frequency.get(row.offeringId)??0)+1);
    return new Set([...selectedOfferingIds.filter(id=>frequency.get(id)!==1),...queue.steps.filter(step=>!step.ambiguousPrimary&&!registrationMarkIdentityKnown(step)).map(step=>step.offeringId)]);
  },[evaluations,selectedOfferingIds,queue.steps]);
  const chosenSet=useMemo(()=>chosenCourseIds?new Set(chosenCourseIds):undefined,[chosenCourseIds]);
  // Once the actual academic context is loaded, discard progress for replaced
  // offerings. Otherwise switching A → B → A could resurrect A's old mark.
  useEffect(()=>{
    if(!rulesReady||!progressReady||planBusy||analysisRefreshing)return;
    if(queue.steps.length>0)hasObservedLoadedQueue.current=true;
    if(!hasObservedLoadedQueue.current)return;
    setDoneTokens(previous=>{
      const current=reconcileRegistrationTokens(queue.steps,previous,unverifiedOfferingIds,chosenSet);
      return current.length===previous.length?previous:current;
    });
  },[rulesReady,progressReady,planBusy,analysisRefreshing,queue.steps,unverifiedOfferingIds,chosenSet]);
  // The working queue may advance a corequisite. That effective order is
  // guidance, not a preference the student chose to save.
  const displayedSteps=sortMode?[...queue.steps].sort((a,b)=>a.requestedRank-b.requestedRank):queue.steps;
  const stepIds=displayedSteps.map(s=>s.courseId);
  // A checked item is valid only for its exact currently selected group and
  // course code. Changing a group's offering invalidates its old check mark.
  const completedCourses=completedRegistrationCourseIds(queue.steps,activeDoneTokens);
  const copyReady=rulesReady&&progressReady&&!analysisRefreshing&&!planBusy&&!sortMode;
  const readiness=registrationReadiness(queue.steps,chosenCourseIds,completedCourses,copyReady);
  const next=readiness.next;
  const rowStates=new Map(queue.steps.map(step=>[step.courseId,registrationRowState(step,completedCourses,copyReady)]));
  const filters=[['all','همه'],['ready','آماده کپی'],['waiting','منتظر همنیاز'],['review','نیازمند بررسی'],['marked','علامت‌خورده'],['checking','در حال بررسی']] as const;
  const visibleSteps=sortMode||statusFilter==='all'?displayedSteps:displayedSteps.filter(step=>rowStates.get(step.courseId)===statusFilter);
  const quickCopyState=registrationQueueCopyState({
    total:queue.steps.length,marked:completedCourses.size,unverifiedCount:unverifiedOfferingIds.size,
    ambiguousCount:queue.steps.filter(step=>step.ambiguousPrimary).length,
    missingCourseCount:readiness.missing.length,
    refreshing:analysisRefreshing,saving:planBusy,sorting:sortMode,
    checking:loading||!progressReady,rulesReady,next,
  });
  useLayoutEffect(()=>()=>{copyRequest.current++;},[academicContextKey,queue,copyReady,activeDoneTokens,next?.offeringId]);
  const copy=async(value:string|null,courseName:string)=>{
    const revision=++copyRequest.current;
    const isCurrent=()=>revision===copyRequest.current;
    if(planBusy){setCopyState('برنامه در حال ذخیره است؛ پس از پایان، کد معتبر را کپی کن.');return;}
    if(!value||!copyReady){setCopyState('کد معتبر در دسترس نیست؛ پس از تکمیل بررسی دوباره تلاش کن.');return;}
    setCopyNotice(null);
    const ok=await copyTextWithFallback(value,isCurrent);
    if(isCurrent())setCopyState(ok?`کد «${courseName}» کپی شد.`:`کپی خودکار ممکن نیست؛ کد ${value} را انتخاب و دستی کپی کن.`);
  };
  const toggleDone=(step:RegistrationStep)=>{
    if(!progressReady||planBusy||analysisRefreshing||!registrationMarkIdentityKnown(step))return;
    const token=registrationProgressToken(step);
    if(!activeDoneTokens.includes(token)&&(!rulesReady||step.dependencyCourseIds.some(id=>!completedCourses.has(id))))return;
    setDoneTokens(prev=>prev.includes(token)?prev.filter(x=>x!==token):[...prev,token]);
  };
  const move=async(index:number,direction:-1|1)=>{
    const target=index+direction;
    if(reorderLock.current||planBusy||analysisRefreshing||target<0||target>=stepIds.length)return;
    const order=[...stepIds];[order[index],order[target]]=[order[target],order[index]];
    reorderLock.current=true;
    setReordering(true);
    setCopyState('در حال ذخیرهٔ ترتیب دلخواه…');
    try {
      // The live dashboard returns false if saving failed. Demo callbacks may
      // return void; they must never be mistaken for a rejected save.
      const saved=await onReorderCourses(order);
      if(saved===false)throw new Error('save rejected');
      setCopyState('ترتیب دلخواه ذخیره شد؛ تقدم همنیازها در صورت نیاز رعایت می‌شود.');
    } catch {
      setCopyState('ترتیب ذخیره نشد؛ چیدمان قبلی حفظ شده است. دوباره تلاش کن.');
    } finally {
      reorderLock.current=false;
      setReordering(false);
    }
  };

  return <section dir="rtl" aria-label="صف سریع ثبت دروس" className="darschin-page space-y-3 vh-registration-queue">
    <div className="dc-workspace-hero flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-3" data-tone="violet">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-bold text-teal-950 dark:text-teal-100">
          <Zap className="h-4 w-4"/> صف ثبت و اولویت‌ها
        </h2>
        <p className="mt-0.5 text-xs leading-6 text-teal-900 dark:text-teal-300">
          {queue.steps.length} درس · {completedCourses.size} گروه علامت‌خورده در همین مرورگر
        </p>
        <p id="registration-queue-copy-state" role="status" data-copy-state={quickCopyState} className="mt-0.5 text-xs leading-6 text-teal-900 dark:text-teal-300">
          {queueCopyMessage[quickCopyState]}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="کپی کد درس بعدی" aria-describedby="registration-queue-copy-state" onClick={()=>void copy(next?.copyCode||null,next?.courseName||'درس بعدی')}
          disabled={!copyReady||!next?.copyCode} className="inline-flex min-h-11 items-center gap-1 rounded-full dc-primary-action px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50">
          <ClipboardCopy className="h-4 w-4"/> کپی بعدی
        </button>
        <button type="button" aria-pressed={sortMode} aria-controls="registration-queue-list"
          onClick={()=>setSortMode(value=>!value)} disabled={reordering||planBusy||analysisRefreshing||queue.steps.length<2}
          className="dc-glass-choice min-h-11 rounded-full border px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-45">
          {sortMode?'اتمام چیدمان':'چیدمان'}
        </button>
        <button type="button" disabled={planBusy} onClick={onEditPriorities} className="min-h-11 rounded-full dc-secondary-action px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-teal-600">ویرایش درس‌ها</button>
      </div>
    </div>
    {readiness.chosen>0&&<section aria-label="پوشش صف ثبت" className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[{label:'درس منتخب',value:readiness.chosen},{label:'درس در صف',value:readiness.queued},{label:'بدون گروه در صف',value:readiness.missing.length},{label:'آمادهٔ کپی بعدی',value:readiness.actionable}].map(item=><div key={item.label} className="min-w-0">
          <span className="block text-slate-600 dark:text-slate-300">{item.label}</span>
          <strong className="text-base tabular-nums">{item.value===null?'—':item.value.toLocaleString('fa-IR')}</strong>
        </div>)}
      </div>
      {readiness.missing.length>0&&<p className="mt-1 text-xs leading-6 text-amber-900 dark:text-amber-200">بعضی درس‌های منتخب هنوز در صف گروه ندارند؛ در بخش استاد و ساعت بررسی کن.</p>}
      <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">تیک‌های مرورگر، تأیید ثبت در معیار نیستند.</p>
    </section>}
    {next&&copyReady&&<div className="vh-queue-next" data-next-registration-course={next.courseId}><div><span>درس بعدی در صف</span><strong>{next.courseName}</strong></div><div><span>کد درس / شماره گروه</span><strong><bdi>{next.copyCode}</bdi> · <bdi>{next.groupCode}</bdi></strong></div><p>{next.codeFromOffering?'کد از گزارش ارائه آمده؛ در معیار تطبیق بده.':'کد کاتالوگ است؛ قبل از ثبت در معیار بررسی کن.'}</p></div>}
    {!sortMode&&queue.steps.length>0&&<div className="vh-queue-filters" role="group" aria-label="فیلتر وضعیت صف ثبت">{filters.map(([id,label])=><button type="button" key={id} aria-pressed={statusFilter===id} className="min-h-11 rounded-lg border px-3 text-xs" onClick={()=>setStatusFilter(id)}>{label} ({(id==='all'?queue.steps.length:[...rowStates.values()].filter(state=>state===id).length).toLocaleString('fa-IR')})</button>)}</div>}
    <p className="flex items-start gap-2 px-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
      <LockKeyhole className="mt-1 h-4 w-4 shrink-0"/>
      این فهرست فقط راهنمای ثبت دستی در سامانهٔ معیار است؛ فقط بعد از ثبت واقعی همان گروه، تیکش را بزن. با تغییر گروه یا کد ارائه، تیک قبلی معتبر نیست. کدهای ساختگی دمو هم معتبر نیستند.
    </p>
    {loading&&<p role="status" className="text-xs text-slate-600 dark:text-slate-300"><RefreshCw aria-hidden="true" className="ml-1 inline h-4 w-4 animate-spin motion-reduce:animate-none"/>در حال تطبیق قوانین… کپی سریع پس از بررسی فعال می‌شود.</p>}
    {!loading&&(error||rules.length===0)&&<p role="status" className="rounded-lg bg-amber-50 p-2 text-xs leading-6 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle className="ml-1 inline h-4 w-4"/>{error||'قانون معتبری برای ترتیب خودکار این چارت ثبت نشده؛ ترتیب فعلاً دستی است.'}
      <button type="button" onClick={()=>setRevision(x=>x+1)} className="mr-2 underline">بررسی مجدد</button>
    </p>}
    {sortMode&&<p className="px-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
      اینجا فقط اولویت دلخواه ذخیره می‌شود. در صف ثبت، همنیاز لازم همچنان جلوتر می‌ماند.
    </p>}
    {copyState&&<p role="status" aria-live="polite" className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-950 dark:bg-teal-950 dark:text-teal-200">{copyState}</p>}
    {unverifiedOfferingIds.size>0&&<div id="registration-queue-coverage" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
      <p className="flex-1" role="status">اطلاعات بعضی گروه‌های ذخیره‌شده در گزارش فعلی نیست، کد یا شماره گروه کامل نیست یا شناسهٔ گروه تکراری است. صف فقط گروه‌های قابل تطبیق را نشان می‌دهد؛ انتخاب‌ها و تیک‌ها سر جای خودشان هستند.</p>
      {onRefreshAnalysis&&<button type="button" onClick={onRefreshAnalysis} disabled={planBusy||analysisRefreshing}
        aria-describedby="registration-queue-copy-state" className="min-h-11 rounded-lg border border-current px-3 font-bold focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-50">
        دریافت دوباره تحلیل گروه‌ها
      </button>}
    </div>}
    {queue.steps.length===0&&unverifiedOfferingIds.size===0&&<p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm leading-7 dark:border-slate-700">
      {chosenCourseIds?.length
        ? 'درس‌ها را انتخاب کرده‌ای؛ حالا برای تشکیل صف ثبت، در مرحلهٔ استاد و ساعت، استاد و گروه اول هر درس را مشخص کن.'
        : 'هنوز درسی انتخاب نکرده‌ای؛ ابتدا از مرحلهٔ انتخاب درس‌ها شروع کن.'}
    </p>}
    <ol id="registration-queue-list" tabIndex={-1} className="space-y-1.5" aria-label="ترتیب ثبت دروس">
      {visibleSteps.map((step,index)=>{
        const done=registrationMarkIdentityKnown(step)&&activeDoneTokens.includes(registrationProgressToken(step));
        const offering=evaluations.find(o=>o.offeringId===step.offeringId);
        const locked=step.dependencyCourseIds.some(id=>!completedCourses.has(id));
        const time=[offering?.dayOfWeek,offering?.startTime&&offering?.endTime?`${offering.startTime}–${offering.endTime}`:''].filter(Boolean).join(' · ');
        return <li key={step.courseId} data-registration-state={rowStates.get(step.courseId)} className={`min-w-0 rounded-xl border ${done
          ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/20'
          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
          <div className="flex min-w-0 items-center gap-1.5 px-2 py-1.5 sm:gap-2">
          <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-slate-500 dark:text-slate-300">{sortMode?step.requestedRank:step.effectiveRank}</span>
          <div className="min-w-0 flex-1 text-right">
            <strong title={step.courseName} className="block break-words text-[13px] font-bold leading-5 text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{step.courseName}</strong>
            <span className="vh-queue-row-status">{filters.find(([id])=>id===rowStates.get(step.courseId))?.[1]}</span>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-1">
            {sortMode ? <>
            <button type="button" disabled={reordering||planBusy||analysisRefreshing||index===0} onClick={()=>void move(index,-1)} aria-label={`انتقال ${step.courseName} به بالا`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowUp className="h-4 w-4"/></button>
            <button type="button" disabled={reordering||planBusy||analysisRefreshing||index===queue.steps.length-1} onClick={()=>void move(index,1)} aria-label={`انتقال ${step.courseName} به پایین`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowDown className="h-4 w-4"/></button>
            </> : <>
            <button type="button" disabled={!copyReady||!registrationStepCopyable(step)||locked} onClick={()=>void copy(step.copyCode,step.courseName)}
              aria-label={`کپی کد ${step.courseName}`}
              className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full dc-primary-action px-2 text-xs font-bold disabled:opacity-45">
              <ClipboardCopy className="h-4 w-4"/><span className="hidden sm:inline">کپی</span>
            </button>
            <button type="button" onClick={()=>toggleDone(step)} disabled={!progressReady||(!done&&(!rulesReady||locked))||planBusy||analysisRefreshing||!registrationMarkIdentityKnown(step)} aria-pressed={done}
              aria-label={done?`لغو علامت ثبت ${step.courseName} گروه ${step.groupCode}`:`علامت ثبت ${step.courseName} گروه ${step.groupCode}`}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40 ${done?'border-emerald-500 bg-emerald-100 text-emerald-800 dark:bg-emerald-900':'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
              {done?<CheckCheck className="h-4 w-4"/>:<Check className="h-4 w-4"/>}
            </button>
            </>}
          </div>
          </div>
                    {step.ambiguousPrimary ? (
            <div role="status" data-ambiguous-primary className="space-y-2 px-3 pb-3 text-xs leading-6 text-amber-950 dark:text-amber-100">
              <p>چند گروه برای این درس ذخیره شده است؛ کد یا گروه اول تا زمان انتخاب صریح نمایش داده نمی‌شود.</p>
              {step.dependencyNames.length>0&&<p>ابتدا همنیاز: {step.dependencyNames.join('، ')}</p>}
              {step.warnings.filter(warning=>!warning.includes('بیش از یک گروه')).map((warning,index)=><p key={index}>{warning}</p>)}
              {onResolvePrimary&&<button type="button" disabled={planBusy||analysisRefreshing} className="min-h-11 rounded-xl border border-amber-400 px-3 font-bold underline"
                onClick={event=>onResolvePrimary(step.courseId,event.detail===0)}>مشخص‌کردن گروه اول</button>}
            </div>
          ) : (
            <>          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 px-3 pb-1.5 text-[11px] leading-5">
            <span className="min-w-0 break-words text-slate-500 [overflow-wrap:anywhere] dark:text-slate-300">
              {offering?.instructor||'استاد نامشخص'} · {time||'ساعت نامشخص'} · گروه {step.groupCode||'؟'}
            </span>
            <span className="min-w-0 break-all text-slate-600 dark:text-slate-300">
              کد {step.codeFromOffering ? 'ارائه' : 'تأییدنشده'}: <code dir="ltr" className="font-mono">{step.copyCode||'نامشخص'}</code>
            </span>
          </div>
          {(() => {
            const alternatives = registrationAlternativeSlots(step.courseId,step.offeringId,offeringPriorities[step.courseId]||[],evaluations);
            if (!alternatives.length) return null;
            return <details className="border-t border-amber-100 text-xs dark:border-amber-900/60">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 font-bold text-amber-900 dark:text-amber-200">
                گروه‌های جایگزین به ترتیب ({alternatives.length.toLocaleString('fa-IR')})
              </summary>
              <ol className="space-y-1.5 px-3 pb-3">
                {alternatives.map(slot => {
                  const alternative=slot.row,eligible=slot.eligible;
                  if(!alternative)return <li key={slot.id} data-alternative-state="unverified" data-alternative-rank={slot.rank} className="rounded-xl border border-amber-300 px-2.5 py-2 leading-6">
                    {slot.rank.toLocaleString('fa-IR')}. اطلاعات گروه ذخیره‌شده در گزارش فعلی کامل نیست؛ اولویت حفظ شده است.
                  </li>;
                  return <li key={alternative.offeringId} data-alternative-rank={slot.rank} data-alternative-state={analysisRefreshing?'checking':eligible?'available':'review'} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-2.5 py-2 dark:bg-amber-950/30">
                    <span className="min-w-0 text-[11px] leading-6 text-amber-950 dark:text-amber-100">
                      {slot.rank.toLocaleString('fa-IR')}. {alternative.instructor || 'استاد نامشخص'} · گروه {alternative.groupCode}
                      {analysisRefreshing?<span className="block">در انتظار تحلیل جدید</span>:!eligible && <span className="block text-rose-700 dark:text-rose-300">
                        {alternative.primaryReason || 'این گروه در ارزیابی فعلی مجاز نیست'}</span>}
                    </span>
                    {onSelectPrimaryOffering && <button type="button"
                      disabled={planBusy || analysisRefreshing || !eligible}
                      aria-label={`انتخاب ${alternative.instructor || 'استاد نامشخص'} به‌عنوان استاد اول درس ${step.courseName}`}
                      onClick={() => onSelectPrimaryOffering(step.courseId,alternative.offeringId)}
                      className="min-h-10 rounded-lg border border-amber-400 bg-white px-2.5 font-extrabold text-teal-900 disabled:opacity-45 dark:bg-slate-900 dark:text-teal-200">
                      تبدیل به استاد اول
                    </button>}
                  </li>;
                })}
              </ol>
            </details>;
          })()}
          {(step.warnings.length>0||step.dependencyNames.length>0||step.copyCode?.startsWith('DEMO-')||Boolean(step.groupCode && step.copyCode!==step.groupCode))&&
            <details className="w-full border-t border-amber-100 text-xs text-amber-800 dark:border-amber-900/60 dark:text-amber-300">
              <summary className="cursor-pointer px-8 py-1 font-semibold">جزئیات کد و وابستگی‌ها</summary>
              <div className="space-y-1 px-8 pb-2 leading-6">
                <p>کد: <code dir="ltr">{step.copyCode||'نامشخص'}</code> · گروه: <code dir="ltr">{step.groupCode||'نامشخص'}</code></p>
                {step.groupCode && (
                  <button type="button"
                    disabled={!copyReady||!registrationStepCopyable(step)||locked}
                    onClick={()=>void copy(step.groupCode,`شمارهٔ گروه ${step.courseName}`)}
                    aria-label={`کپی شماره گروه ${step.courseName}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 font-bold text-amber-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-45 dark:border-amber-900 dark:bg-slate-900 dark:text-amber-200">
                    <ClipboardCopy aria-hidden="true" className="h-4 w-4"/> کپی شماره گروه
                  </button>
                )}
                {step.copyCode?.startsWith('DEMO-')&&<p>کد آزمایشی است، برای ثبت واقعی استفاده نکن.</p>}
                {step.dependencyNames.length>0&&<p>ابتدا همنیاز: {step.dependencyNames.join('، ')}</p>}
                {step.warnings.map((text,i)=><p key={i}>{text}</p>)}
              </div>
            </details>}</>
          )}
        </li>
      })}
    </ol>
    {!sortMode&&queue.steps.length>0&&!visibleSteps.length&&<p role="status" className="text-xs p-3">در این وضعیت درسی یافت نشد. <button type="button" className="min-h-11 underline" onClick={()=>setStatusFilter('all')}>نمایش همهٔ درس‌ها</button></p>}
  </section>;
};
