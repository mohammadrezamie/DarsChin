import React, { useEffect } from 'react';
import { usePashoJourney } from '../brand/pasho-journey-context';
import { getPashoJourneyStage, getPashoDisplayedStage } from '../brand/pasho-state';
import type { StudentWorkspaceId } from '../utils/student-workspace-navigation';
import { ArrowLeft, BookOpen, CheckCircle2, GraduationCap, Check, LockKeyhole, UserRound, ClipboardCheck, ListChecks, Clock3, ListOrdered } from 'lucide-react';
import type { AcademicLimitInfo, StudentAcademicProfile } from '../types';

export const STUDENT_JOURNEY_STEPS = [
  { title: 'پروندهٔ تحصیلی', description: 'دانشگاه، رشته، ورودی و نیمسال را بررسی کن.' },
  { title: 'سوابق درس‌ها', description: 'درس‌های واقعاً پاس‌شده و نمره‌های مردودی را ثبت کن.' },
  { title: 'شرایط این ترم', description: 'سقف واحد، ترم تابستان و وضعیت معدل را بررسی کن.' },
  { title: 'انتخاب درس‌ها', description: 'درس‌های مجاز و پیشنهادهای هوشمند را همین‌جا بررسی و انتخاب کن.' },
  { title: 'انتخاب درس‌ها', description: 'درس‌های مجاز و پیشنهادهای هوشمند را همین‌جا بررسی و انتخاب کن.' },
  { title: 'اولویت استاد و جایگزین‌ها', description: 'استاد اول و گروه‌های جایگزین را برای درس‌های منتخب تعیین کن.' },
  { title: 'صف ثبت مشترک', description: 'ترتیب دلخواه را مرور کن و کدها را برای ثبت دستی در معیار کپی کن.' },
] as const;

interface Props {
  step: number;
  productPresentation?: boolean;
  busy: boolean;
  blocked?: boolean;
  hasProfile: boolean;
  hasCurriculum: boolean;
  academicLimits: AcademicLimitInfo | null;
  profile: StudentAcademicProfile | null;
  wishlistCount: number;
  selectedGroupCount?: number;
  reviewingWeek?: boolean;
  displayedWorkspace?: StudentWorkspaceId;
  displayedRegistrationStage?: 'courses' | 'preferences';
  editingConfirmedCourses?: boolean;
  canReviewConfirmedWeek?: boolean;
  onReviewWeek?: (open: boolean, restoreKeyboardFocus: boolean) => void;
  headingRef?: React.Ref<HTMLHeadingElement>;
  onOpenProfile: () => void;
  onStep: (step: number, restoreKeyboardFocus: boolean) => void;
}

export const StudentJourneyStepper: React.FC<Props> = ({
  step, productPresentation = false, busy, blocked = busy, hasProfile, hasCurriculum, academicLimits, profile, wishlistCount, selectedGroupCount = 0,
  headingRef, onOpenProfile, onStep, reviewingWeek = false, canReviewConfirmedWeek = false, onReviewWeek,
  displayedWorkspace, displayedRegistrationStage = 'courses', editingConfirmedCourses = false,
}) => {
  // Persisted step 3 is a legacy alias of course selection (step 4).
  step=step===3?4:step;
  const reportPashoStage=usePashoJourney();
  const pashoStage=displayedWorkspace
    ?getPashoDisplayedStage(displayedWorkspace,step,reviewingWeek,displayedRegistrationStage,editingConfirmedCourses)
    :getPashoJourneyStage(step,reviewingWeek);
  useEffect(()=>{
    reportPashoStage(pashoStage);
    return ()=>reportPashoStage(undefined);
  },[reportPashoStage,pashoStage]);
  const visibleSteps=[0,1,2,4,5,6];
  const position=visibleSteps.indexOf(step);
  const stageIcons=[UserRound,BookOpen,ClipboardCheck,ListChecks,Clock3,ListOrdered] as const;
  const stageLabels=['پرونده','سوابق','شرایط ترم','انتخاب درس','استاد و ساعت','صف ثبت'] as const;
  const current = reviewingWeek ? {
    title: 'مرور جدول هفتگی',
    description: step === 6 ? 'ساعت کلاس‌ها و امتحان‌ها را بدون تغییر صف ثبت بررسی کن.'
      : 'ساعت کلاس‌های گروه‌های ذخیره‌شده را پیش از باز کردن صف ثبت بررسی کن.',
  } : STUDENT_JOURNEY_STEPS[Math.min(6, Math.max(0, step))];
  const limit = academicLimits?.effectiveMaxUnits;
  return (
    <section aria-label="مسیر گام‌به‌گام آماده‌سازی انتخاب واحد" dir="rtl"
      className={"dc-stepper dc-workspace-hero overflow-hidden rounded-[1.35rem] border border-emerald-200 bg-white p-3.5 shadow-sm dark:border-emerald-950 dark:bg-slate-900 sm:p-5"+(productPresentation?" vh-journey-panel":"")} data-product-journey={productPresentation? "true":undefined}>
      <div className={"flex min-w-0 items-center justify-between gap-3"+(productPresentation?" vh-journey-heading":"")}>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            راهنمای انتخاب واحد · مرحلهٔ {(position + 1).toLocaleString('fa-IR')} از ۶
          </p>
          <h2 ref={headingRef} tabIndex={-1} className="mt-1 flex items-center gap-1.5 text-base font-extrabold text-slate-950 dark:text-white sm:text-lg">
            <GraduationCap aria-hidden="true" className="h-5 w-5 shrink-0 text-teal-800 dark:text-teal-200" /> {current.title}
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">{current.description}</p>
        </div>
        <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs font-extrabold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {productPresentation?<span className="vh-journey-counter">{Math.max(1,position+1).toLocaleString('fa-IR')} / ۶</span>:<>{Math.round((position / 5) * 100).toLocaleString('fa-IR')}٪</>}
        </span>
      </div>
      <div className={productPresentation?"vh-journey-track":"mt-3 grid grid-cols-6 gap-1.5"} aria-label="پیشرفت مراحل">
        {visibleSteps.map((index, ordinal) => {const item=STUDENT_JOURNEY_STEPS[index],Icon=stageIcons[ordinal],state=index===step?"current":index<step?"complete":"upcoming";return (
          <button key={item.title} type="button" disabled={blocked || index > step}
            onClick={event => reviewingWeek && index === step ? onReviewWeek?.(false, event.detail === 0) : onStep(index, event.detail === 0)} title={item.title}
            aria-label={'مرحلهٔ ' + (ordinal + 1).toLocaleString('fa-IR') + ': ' + item.title}
            aria-current={index === step ? 'step' : undefined}
            data-journey-state={productPresentation?state:undefined}
            className={productPresentation?"vh-journey-stage":"flex min-h-7 min-w-0 items-center rounded-lg focus-visible:ring-2 focus-visible:ring-emerald-600"}>
            {productPresentation?<><span className="vh-journey-stage-icon" aria-hidden="true"><Icon size={18}/></span><span className="vh-journey-stage-label" aria-hidden="true">{stageLabels[ordinal]}</span><span className="vh-journey-stage-state" aria-hidden="true">{state==="complete"?<Check size={14}/>:state==="upcoming"?<LockKeyhole size={13}/>:<span className="vh-journey-stage-dot"/>}</span></>:<><span aria-hidden="true" className={'h-4 w-full rounded-lg transition-colors motion-reduce:transition-none ' +
              (index <= step ? 'bg-emerald-700 dark:bg-emerald-400' : 'bg-slate-200 opacity-70 dark:bg-slate-700')}/>
            <span className="sr-only">{item.title}</span></>}
          </button>
        );})}
      </div>
      {step === 0 && <p className="mt-3 rounded-xl bg-sky-50 p-3 text-xs leading-7 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
        اطلاعات نمونهٔ سامانه به‌معنای تأیید پروندهٔ تو نیست. ابتدا دانشگاه، مقطع، رشته، ورودی و نیمسال را بررسی و ذخیره کن.
      </p>}
      {step === 1 && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-7 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        فقط درس واقعاً قبول‌شده را پاس‌شده ثبت کن. اگر ریاضی مهندسی را افتاده‌ای ولی سیگنال‌وسیستم را بعداً پاس کرده‌ای، سیگنال‌وسیستم پاس است و ریاضی مهندسی هنوز باید بررسی شود.
      </p>}
      {step === 2 && <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs leading-7 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100">
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-bold">
          <span>نیمسال: {academicLimits?.isSummer === true ? 'تابستان' : academicLimits?.isSummer === false ? 'عادی' : 'هنوز تأیید نشده'}</span>
          <span>معدل قبلی: {typeof profile?.previousTermGpa === 'number' ? profile.previousTermGpa.toLocaleString('fa-IR') : 'هنوز ثبت نشده'}</span>
          <span>سقف مؤثر: {typeof limit === 'number' ? limit.toLocaleString('fa-IR') + ' واحد' : 'نیازمند دریافت از سامانه'}</span>
        </div>
        <p className="mt-1">این عدد از تنظیمات و تحلیل سمت سرور به دست می‌آید؛ مجوز قطعی انتخاب واحد دانشگاه نیست. اگر معدل یا نیمسال اشتباه است، پرونده را اصلاح کن.</p>
      </div>}
      {step === 4 && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs leading-7 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200">
        {wishlistCount.toLocaleString('fa-IR')} درس انتخاب کرده‌ای. حالا استاد و گروه اول هر درس را تعیین کن؛ هنوز چیزی در سامانه معیار ثبت نشده است.
      </p>}
      {step === 5 && !reviewingWeek && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs leading-7 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200">
        از {wishlistCount.toLocaleString('fa-IR')} درسِ انتخاب‌شده، {selectedGroupCount.toLocaleString('fa-IR')} درس استاد اولِ مجاز دارد. برای هر درس می‌توانی گروه جایگزین هم تعیین کنی؛ درس‌های بدون استاد اول آماده نیستند.
      </p>}
      {step === 4 && wishlistCount === 0 && <p role="status" className="mt-2 text-xs font-bold text-amber-700 dark:text-amber-300">حداقل یک درس را انتخاب کن تا سراغ استاد و گروه بروی.</p>}
      {step === 5 && selectedGroupCount === 0 && <p role="status" className="mt-2 text-xs font-bold text-amber-700 dark:text-amber-300">برای ادامه، دست‌کم یک استاد اول مجاز برای درس‌های منتخب تعیین کن؛ گروه‌های قدیمی حساب نمی‌شوند.</p>}
      <div className={"mt-4 flex flex-wrap items-center gap-2"+(productPresentation?" vh-journey-actions":"")}>
        {(step === 0 || step === 2) && <button type="button" onClick={onOpenProfile}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <BookOpen className="h-4 w-4" aria-hidden="true" /> {hasProfile ? 'اصلاح پرونده' : 'تکمیل پروندهٔ تحصیلی'}
        </button>}
        {step < 6 ? <button type="button" disabled={blocked || (step === 0 && (!hasProfile || !hasCurriculum)) || (step === 2 && !academicLimits) || (step === 4 && wishlistCount === 0) || (step === 5 && selectedGroupCount === 0)}
          onClick={event => step === 5 && onReviewWeek && !reviewingWeek
            ? onReviewWeek(true, event.detail === 0) : onStep(step===2?4:step+1, event.detail === 0)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl dc-primary-action px-4 text-sm font-bold text-white focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50">
          {busy ? 'در حال ذخیره…' : step === 0 ? 'پرونده‌ام را بررسی و تأیید کردم' :
            step === 1 ? 'سوابق ثبت‌شده را بررسی کردم' : step === 2 ? 'انتخاب درس‌ها و پیشنهادها' : step === 4 ? 'انتخاب استاد و ساعت' : reviewingWeek || !onReviewWeek ? 'رفتن به صف ثبت' : 'مرور جدول هفتگی'}
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        </button> : !reviewingWeek && <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5" /> همهٔ بخش‌ها را مرور کردی. برنامهٔ نهایی همچنان باید با قوانین و اطلاعات واقعی بررسی شود.
        </p>}
        {step === 6 && !reviewingWeek && canReviewConfirmedWeek && onReviewWeek && <button type="button" disabled={blocked}
          onClick={event => onReviewWeek(true, event.detail === 0)}
          className="min-h-11 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">
          بازبینی جدول هفتگی
        </button>}
        {step > 0 && <button type="button" disabled={blocked} onClick={event => reviewingWeek ? onReviewWeek?.(false, event.detail === 0) : onStep(step===4?2:step-1, event.detail === 0)}
          className="min-h-11 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">
          {reviewingWeek ? (step === 6 ? 'بازگشت به صف ثبت' : 'بازگشت به استاد و ساعت') : 'مرحلهٔ قبل'}
        </button>}
      </div>
    </section>
  );
};
