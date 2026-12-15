import { Check } from 'lucide-react';
// ============================================================================
// DARSCHYN (درس‌چین) - Course Planning, Priority Engine & Conflict Timetable
// ============================================================================

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Clock,
  User,
  BookOpen,
  Download,
  Printer,
  Copy,
  ArrowUp,
  ArrowDown,
  Layers,
  Sparkles,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  Plus,
  ArrowRightLeft,
  ShieldCheck,
  Info,
  CalendarCheck,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { CourseEligibilityResult, AcademicLimitInfo } from '../types';
import { ExamCalendar } from './ExamCalendar';
import { FluidWeekTimetable } from './FluidWeekTimetable';
import { prepareExamCalendarExport, serializeExamCalendar, downloadICSFile } from '../utils/calendar';
import { copyTextWithFallback } from '../utils/clipboard';
import { clockMinutes, detectPlanConflicts, normalizedClassDay, normalizedExamDay, preparePlanOffering, unverifiedSameDayExam } from '../domain/plan-conflicts';

const formatClock = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60].map(part => String(part).padStart(2, '0')).join(':');

export interface PlannedCourseCardData {
  courseId: string;
  courseName: string;
  courseCode: string;
  units: number;
  category?: string;
  selectedOffering: CourseEligibilityResult;
  fallbackOfferings: CourseEligibilityResult[];
  availableOfferings: CourseEligibilityResult[];
  missingPrerequisites?: { code: string; name: string }[];
  missingCorequisites?: { code: string; name: string }[];
  hasLectureConflict: boolean;
  hasExamConflict: boolean;
  conflictDetails: string[];
  examTimeReviewDetails: string[];
}

export type PlannerView = 'priorities' | 'timetable' | 'exams';

interface SchedulePlannerProps {
  plannerView?: PlannerView;
  onPlannerViewChange?: (view: PlannerView) => void;
  profile?: any;
  currentTerm?: any;
  academicLimits?: AcademicLimitInfo | null;
  evaluations: CourseEligibilityResult[];
  selectedOfferingIds: string[];
  coursePriorities?: string[];
  offeringPriorities?: Record<string, string[]>;
  onToggleScheduleOffering: (offeringId: string) => void;
  onSelectPrimaryOffering?: (courseId: string, offeringId: string) => void;
  onAddFallbackOffering?: (courseId: string, offeringId: string) => void;
  onRemoveFallbackOffering?: (courseId: string, offeringId: string) => void;
  onReorderCourses?: (newCourseOrder: string[]) => void;
  onClearSchedule: () => void;
  onOpenOfferings?: () => void;
  productName?: string;
  hidePriorityTab?: boolean;
  planBusy?: boolean;
  analysisRefreshing?: boolean;
  isDemo?: boolean;
}

export const SchedulePlanner: React.FC<SchedulePlannerProps> = ({
  evaluations,
  selectedOfferingIds,
  coursePriorities = [],
  offeringPriorities = {},
  onToggleScheduleOffering,
  onSelectPrimaryOffering,
  onAddFallbackOffering,
  onRemoveFallbackOffering,
  onReorderCourses,
  onClearSchedule,
  onOpenOfferings,
  productName = 'درس‌چین',
  academicLimits,
  hidePriorityTab = false,
  planBusy = false,
  analysisRefreshing = false,
  isDemo = false,
  plannerView,
  onPlannerViewChange,
}) => {
  const [localPlannerView, setLocalPlannerView] = useState<PlannerView>(hidePriorityTab ? 'timetable' : 'priorities');
  const requestedPlannerView = plannerView ?? localPlannerView;
  const activePlannerTab = hidePriorityTab && requestedPlannerView === 'priorities' ? 'timetable' : requestedPlannerView;
  const setActivePlannerTab = (view: PlannerView) => {
    if (hidePriorityTab && view === 'priorities') return;
    if (plannerView === undefined) setLocalPlannerView(view);
    onPlannerViewChange?.(view);
  };
  const [copyFeedback, setCopyFeedback] = useState<{ code: string; success: boolean } | null>(null);
  useEffect(() => {
    if (!copyFeedback) return;
    const timeout = window.setTimeout(() => setCopyFeedback(null), 2400);
    return () => window.clearTimeout(timeout);
  }, [copyFeedback]);
  const handleCopyCode = async (code: string) => {
    const success = await copyTextWithFallback(code);
    setCopyFeedback({ code, success });
  };
  
  const [addingFallbackForCourseId, setAddingFallbackForCourseId] = useState<string | null>(null);

  // Group all evaluations by Course
  const courseGroups = useMemo(() => {
    const map = new Map<string, CourseEligibilityResult[]>();
    evaluations.forEach((item) => {
      const cId = item.courseId || item.courseCode || item.courseName;
      if (!map.has(cId)) {
        map.set(cId, []);
      }
      map.get(cId)!.push(item);
    });
    return map;
  }, [evaluations]);

  // Determine active selected offerings
  const { selectedOfferings, unavailableOfferingCount } = useMemo(() => {
    const savedIds = new Set(selectedOfferingIds);
    const selectedOfferings = evaluations.filter(({ offeringId }) => savedIds.has(offeringId));
    const visibleIds = new Set(selectedOfferings.map(({ offeringId }) => offeringId));
    return {
      selectedOfferings,
      unavailableOfferingCount: [...savedIds].filter(id => !visibleIds.has(id)).length,
    };
  }, [evaluations, selectedOfferingIds]);
  const hasPartialCoverage = unavailableOfferingCount > 0;

  const timetableView = useRef<HTMLDivElement>(null);
  const timetableEmpty = useRef<HTMLParagraphElement>(null);
  const focusedLastRemoval = useRef<string | null>(null);

  useEffect(() => {
    const id = focusedLastRemoval.current;
    if (id === null || selectedOfferingIds.includes(id)) return;
    focusedLastRemoval.current = null;
    if (selectedOfferings.length === 0 && document.activeElement === document.body) {
      timetableEmpty.current?.focus({ preventScroll: true });
    }
  }, [selectedOfferingIds, selectedOfferings]);

  const removeTimetableOffering = (id: string) => {
    if (planBusy) return;
    const active = document.activeElement;
    focusedLastRemoval.current = selectedOfferings.length === 1 &&
      active instanceof HTMLButtonElement && timetableView.current?.contains(active) ? id : null;
    onToggleScheduleOffering(id);
  };

  const examExport = useMemo(() => prepareExamCalendarExport(selectedOfferings), [selectedOfferings]);
  const exportableExamCount = examExport.entries.length;
  const { ambiguousCourses } = examExport;
  const { interval, startOnly, dateOnly, omitted: omittedExamCount } = examExport.counts;
  const hasExamExportCoverage = exportableExamCount > 0 || omittedExamCount > 0 || ambiguousCourses.length > 0;
  const exportCoverageDescription = [
    hasPartialCoverage ? 'saved-plan-coverage' : '',
    hasExamExportCoverage ? 'exam-export-coverage' : '',
  ].filter(Boolean).join(' ') || undefined;

  // UI and API use exactly the same confirmed clash engine. Unknown class
  // times are not conflicts, but must be reflected in the coverage summary.
  const { lectureConflicts, examConflicts, examTimeReview, conflictMap, examTimeReviewMap, unverifiedClassCount } = useMemo(() => {
    const lConflicts: { offering1: string; offering2: string; day: string; time: string }[] = [];
    type ExamPair = { offering1: string; offering2: string; date: string };
    const eConflicts: ExamPair[] = [];
    const eReview: ExamPair[] = [];
    const cMap = new Map<string, string[]>();
    const eReviewMap = new Map<string, string[]>();
    const lookup = new Map(selectedOfferings.map(row => [row.offeringId, row]));
    const source = selectedOfferings.map(row => ({
      id: row.offeringId, courseId: row.courseId,
      dayOfWeek: row.dayOfWeek, startTime: row.startTime, endTime: row.endTime,
      examDate: row.examDate,
    }));
    const note = (id: string, message: string, map = cMap) => {
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(message);
    };
    for (const collision of detectPlanConflicts(source)) {
      const left = lookup.get(collision.offeringIds[0]);
      const right = lookup.get(collision.offeringIds[1]);
      if (!left || !right) continue;
      if (collision.kind === 'CLASS') {
        const day = normalizedClassDay(left.dayOfWeek);
        const leftStart = clockMinutes(left.startTime || '');
        const rightStart = clockMinutes(right.startTime || '');
        const leftEnd = clockMinutes(left.endTime || '');
        const rightEnd = clockMinutes(right.endTime || '');
        if (!day || leftStart === null || rightStart === null || leftEnd === null || rightEnd === null) continue;
        const start = formatClock(Math.max(leftStart, rightStart));
        const end = formatClock(Math.min(leftEnd, rightEnd));
        lConflicts.push({ offering1: left.courseName, offering2: right.courseName, day, time: `${start}–${end}` });
        note(left.offeringId, `تداخل ساعت کلاسی با درس «${right.courseName}» (${day} ساعت ${start} تا ${end})`);
        note(right.offeringId, `تداخل ساعت کلاسی با درس «${left.courseName}» (${day} ساعت ${start} تا ${end})`);
      } else {
        const date = normalizedExamDay(left.examDate) || '';
        eConflicts.push({
          offering1: left.courseName, offering2: right.courseName,
          date,
        });
        note(left.offeringId, `تداخل دقیق زمان امتحان با درس «${right.courseName}» (${left.examDate})`);
        note(right.offeringId, `تداخل دقیق زمان امتحان با درس «${left.courseName}» (${right.examDate})`);
      }
    }
    for (let i = 0; i < selectedOfferings.length; i++) {
      for (let j = i + 1; j < selectedOfferings.length; j++) {
        const left = selectedOfferings[i], right = selectedOfferings[j];
        if (left.courseId === right.courseId) continue;
        const date = unverifiedSameDayExam(left.examDate, right.examDate);
        if (!date) continue;
        eReview.push({ offering1: left.courseName, offering2: right.courseName, date });
        note(left.offeringId, `همزمانی روز امتحان با درس «${right.courseName}» (تاریخ ${date}؛ ساعت‌ها را بررسی کنید)`, eReviewMap);
        note(right.offeringId, `همزمانی روز امتحان با درس «${left.courseName}» (تاریخ ${date}؛ ساعت‌ها را بررسی کنید)`, eReviewMap);
      }
    }
    return {
      lectureConflicts: lConflicts, examConflicts: eConflicts, examTimeReview: eReview,
      conflictMap: cMap, examTimeReviewMap: eReviewMap,
      unverifiedClassCount: source.filter(offering => !preparePlanOffering(offering).session).length,
    };
  }, [selectedOfferings]);

  // Construct structured planned course cards
  const plannedCourses: PlannedCourseCardData[] = useMemo(() => {
    // Collect all courses that have either a selected offering OR fallbacks in offeringPriorities
    const plannedCourseIdSet = new Set<string>();

    selectedOfferings.forEach((o) => {
      const cId = o.courseId || o.courseCode || o.courseName;
      plannedCourseIdSet.add(cId);
    });

    Object.keys(offeringPriorities).forEach((cId) => {
      if (offeringPriorities[cId]?.length > 0) {
        plannedCourseIdSet.add(cId);
      }
    });

    // Sort courses by coursePriorities if provided
    const sortedCourseIds = Array.from(plannedCourseIdSet).sort((a, b) => {
      const indexA = coursePriorities.indexOf(a);
      const indexB = coursePriorities.indexOf(b);
      if (indexA !== -1 && indexB !== -1) return indexA - indexB;
      if (indexA !== -1) return -1;
      if (indexB !== -1) return 1;
      return 0;
    });

    return sortedCourseIds.map((cId) => {
      const allCourseOfferings = courseGroups.get(cId) || [];
      const priorityOfferingIds = offeringPriorities[cId] || [];

      // 1. Primary offering: selected from selectedOfferingIds OR first in priorityOfferingIds OR first available
      let primary = allCourseOfferings.find((o) => selectedOfferingIds.includes(o.offeringId));
      if (!primary && priorityOfferingIds.length > 0) {
        primary = allCourseOfferings.find((o) => o.offeringId === priorityOfferingIds[0]);
      }
      if (!primary && allCourseOfferings.length > 0) {
        primary = allCourseOfferings[0];
      }

      // 2. Fallback offerings: items in priorityOfferingIds or designated fallbacks excluding primary
      const fallbacks: CourseEligibilityResult[] = [];
      priorityOfferingIds.forEach((offId) => {
        if (primary && offId !== primary.offeringId) {
          const fb = allCourseOfferings.find((o) => o.offeringId === offId);
          if (fb && !fallbacks.some((f) => f.offeringId === fb.offeringId)) {
            fallbacks.push(fb);
          }
        }
      });

      // 3. Available offerings that are not chosen as primary or fallback
      const available = allCourseOfferings.filter(
        (o) =>
          o.offeringId !== primary?.offeringId &&
          !fallbacks.some((f) => f.offeringId === o.offeringId)
      );

      const conflicts = primary ? conflictMap.get(primary.offeringId) || [] : [];
      const hasLConflict = conflicts.some((c) => c.includes('کلاسی'));
      const hasEConflict = conflicts.some((c) => c.includes('امتحان'));

      return {
        courseId: cId,
        courseName: primary?.courseName || allCourseOfferings[0]?.courseName || 'درس نامشخص',
        courseCode: primary?.courseCode || allCourseOfferings[0]?.courseCode || '---',
        units: primary?.units || allCourseOfferings[0]?.units || 3,
        category: primary?.category || allCourseOfferings[0]?.category,
        selectedOffering: primary!,
        fallbackOfferings: fallbacks,
        availableOfferings: available,
        missingPrerequisites: primary?.missingPrerequisites,
        missingCorequisites: primary?.missingCorequisites,
        hasLectureConflict: hasLConflict,
        hasExamConflict: hasEConflict,
        conflictDetails: conflicts,
        examTimeReviewDetails: primary ? examTimeReviewMap.get(primary.offeringId) ?? [] : [],
      };
    }).filter((pc) => pc.selectedOffering !== undefined);
  }, [
    selectedOfferings,
    offeringPriorities,
    coursePriorities,
    courseGroups,
    conflictMap,
    examTimeReviewMap,
    selectedOfferingIds,
  ]);

  // The selected units are local facts; credit limits and semester status
  // come from the server report, never a GPA or term-number guess.
  const creditLimits = academicLimits &&
    Number.isFinite(academicLimits.effectiveMinUnits) &&
    Number.isFinite(academicLimits.effectiveMaxUnits) &&
    academicLimits.effectiveMinUnits >= 0 &&
    academicLimits.effectiveMaxUnits > 0 &&
    academicLimits.effectiveMinUnits <= academicLimits.effectiveMaxUnits
      ? { min: academicLimits.effectiveMinUnits, max: academicLimits.effectiveMaxUnits,
          isSummer: academicLimits.isSummer, isFinalSemester: academicLimits.isFinalSemester,
          isGradeA: academicLimits.isGradeA }
      : null;

  const extraUnits = selectedOfferings.reduce((sum, item) => item.isExtraUnit ? sum + (item.units || 0) : sum, 0);
  const totalUnits = selectedOfferings.reduce((sum, item) => {
    const isExtra = item.isExtraUnit;
    if (isExtra) return sum;
    return sum + (item.units || 0);
  }, 0);

  const capacityRemaining = creditLimits && !hasPartialCoverage ? creditLimits.max - totalUnits : null;

  const unitsStatusColor = !creditLimits || hasPartialCoverage
    ? 'text-slate-800 dark:text-slate-200'
    : totalUnits < creditLimits.min
      ? 'text-amber-600 dark:text-amber-400'
      : totalUnits > creditLimits.max
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-emerald-600 dark:text-emerald-400';

  // Course reordering
  const handleMoveCourse = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= plannedCourses.length) return;

    const currentOrder = plannedCourses.map((pc) => pc.courseId);
    const newOrder = [...currentOrder];
    const temp = newOrder[index];
    newOrder[index] = newOrder[targetIndex];
    newOrder[targetIndex] = temp;

    if (onReorderCourses) {
      onReorderCourses(newOrder);
    }
  };

  // Offering Promotion (make fallback into primary)
  
  const handlePromoteOffering = (courseId: string, offeringId: string) => {
    if (onSelectPrimaryOffering) {
      onSelectPrimaryOffering(courseId, offeringId);
    } else {
      // Find the current primary offering for this course
      const courseOfferings = courseGroups.get(courseId) || [];
      const currentPrimary = courseOfferings.find(o => selectedOfferingIds.includes(o.offeringId));
      if (currentPrimary) {
        onToggleScheduleOffering(currentPrimary.offeringId);
      }
      setTimeout(() => {
        onToggleScheduleOffering(offeringId);
      }, 50);
    }
  };


  const handleExportExams = () => {
    if (exportableExamCount === 0) return;
    const icsContent = serializeExamCalendar(examExport);
    downloadICSFile(`darschyn-exams-${Date.now()}.ics`, icsContent);
  };

  const totalConflictsCount = lectureConflicts.length + examConflicts.length;
  const hasIncompleteConflictCoverage = hasPartialCoverage || unverifiedClassCount > 0 || omittedExamCount > 0;
  const printableCount = activePlannerTab === 'priorities' ? plannedCourses.length : selectedOfferings.length;
  const printViewLabel = activePlannerTab === 'exams' ? 'تقویم امتحانات'
    : activePlannerTab === 'timetable' ? 'جدول هفتگی' : 'اولویت دروس';

  return (
    <div className="space-y-5 vh-planner" id="schedule-planner-container" data-planner-view={activePlannerTab}>
      <header className="mb-6 hidden border-b pb-4 text-center text-black print:block">
        <h1 className="mb-1 text-2xl font-black">سامانه تصمیم‌یار انتخاب واحد {productName}</h1>
        <h2 className="text-base font-bold">{printViewLabel}</h2>
        <p className="mt-1 text-xs">این برگه برای برنامه‌ریزی است؛ رسید ثبت‌نام در سامانهٔ معیار نیست.</p>
        {isDemo && <p className="mt-1 text-xs font-bold">داده‌های این نسخه نمونه‌اند و به ثبت‌نام واقعی مربوط نیستند.</p>}
        {analysisRefreshing && <p className="mt-1 text-xs font-bold">
          تحلیل برنامه در حال به‌روزرسانی است؛ این برگه اطلاعات فعلاً قابل مشاهده را نشان می‌دهد.
        </p>}
      </header>

      {/* Top Academic Status & Capacity Hub */}
      <div className="vh-planner-summary p-5 sm:p-6 bg-liquid-glass rounded-3xl shadow-xs space-y-4">
        {/* Banner Title & Actions */}
        <div className="vh-planner-header flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-xs border border-teal-100 dark:border-teal-950/60">
              <CalendarIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  برنامه‌ریز و چینش اولویت دروس
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                  {plannedCourses.length} درس در برنامه
                </span>
                {creditLimits?.isFinalSemester && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    ترم پایانی (سقف {creditLimits.max} واحد)
                  </span>
                )}
                {creditLimits?.isGradeA && !creditLimits.isFinalSemester && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                    معدل الف (سقف {creditLimits.max} واحد)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                واحدهای انتخابی، جدول کلاس‌ها و بررسی تداخل امتحان‌ها؛ این برنامه رسید ثبت‌نام رسمی نیست.
              </p>
            </div>
          </div>

          {/* Action Tools */}
          <div className="vh-planner-tools flex flex-wrap items-center gap-2 self-stretch lg:self-auto justify-end print:hidden">
            

            <button
              id="btnPrintSchedule"
              type="button"
              disabled={printableCount === 0}
              onClick={() => { if (printableCount > 0) window.print(); }}
              className="min-h-11 px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-xl transition-colors text-xs flex items-center gap-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={`چاپ ${printViewLabel}`}
              title={`چاپ ${printViewLabel} (PDF)`}
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>چاپ {printViewLabel}</span>
            </button>

            <button
              id="btnExportICS"
              type="button"
              disabled={exportableExamCount === 0}
              aria-describedby={exportCoverageDescription}
              aria-label="دانلود تقویم امتحانات (ICS)"
              onClick={handleExportExams}
              className="min-h-11 px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-xl transition-colors text-xs flex items-center gap-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              title="دانلود تقویم امتحانات (ICS)"
            >
              <Download className="w-4 h-4" />
              <span>تقویم ICS</span>
            </button>

            {plannedCourses.length > 0 && (
              <button
                id="btnClearSchedule"
                type="button"
                disabled={planBusy}
                onClick={onClearSchedule}
                className="min-h-11 inline-flex items-center gap-1.5 px-3 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900 transition-colors text-xs disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="پاکسازی کل برنامه"
                title="پاکسازی کل برنامه"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>پاکسازی برنامه</span>
              </button>
            )}
          </div>
        </div>
        {hasPartialCoverage && (
          <section aria-label="پوشش گروه‌های برنامه" className="rounded-xl border border-amber-300 p-3 text-xs leading-6 text-amber-900 dark:border-amber-700 dark:text-amber-200 print:text-black">
            <p id="saved-plan-coverage" role="status">
              اطلاعات {unavailableOfferingCount.toLocaleString('fa-IR')} گروه ذخیره‌شده در گزارش فعلی نیست. این گروه‌ها از برنامه حذف نشده‌اند؛ جدول، بررسی تداخل و خروجی تقویم فقط گروه‌های قابل مشاهده را پوشش می‌دهند.
            </p>
          </section>
        )}
        {hasExamExportCoverage && (
          <div id="exam-export-coverage" className="space-y-1 text-xs leading-5 text-slate-700 dark:text-slate-200 print:hidden" aria-live="polite">
            {exportableExamCount > 0 && (
              <p>
                فایل تقویم:{' '}
                {[
                  interval > 0 ? `${interval.toLocaleString('fa-IR')} امتحان با شروع و پایان` : '',
                  startOnly > 0 ? `${startOnly.toLocaleString('fa-IR')} یادآور ساعت شروع` : '',
                  dateOnly > 0 ? `${dateOnly.toLocaleString('fa-IR')} یادآور فقط تاریخ` : '',
                ].filter(Boolean).join('، ')}.
                {startOnly + dateOnly > 0 && ' یادآورها بازه‌ای را در تقویم اشغال نمی‌کنند.'}
              </p>
            )}
            {omittedExamCount > 0 && (
              <p className="text-amber-900 dark:text-amber-200">
                {exportableExamCount === 0 && ambiguousCourses.length === 0
                  ? 'برای درس‌های انتخاب‌شده هیچ تاریخ معتبری برای خروجی تقویم وجود ندارد.'
                  : `${omittedExamCount.toLocaleString('fa-IR')} درس بدون تاریخ معتبر در فایل تقویم قرار نمی‌گیرد.`}
              </p>
            )}
            {ambiguousCourses.length > 0 && (
              <div data-testid="exam-export-group-review" className="text-amber-900 dark:text-amber-200">
                <p>گروه اول مشخص نیست. تا انتخاب گروه اول، امتحان این درس‌ها در فایل تقویم قرار نمی‌گیرد:</p>
                <ul className="list-inside list-disc break-words">
                  {ambiguousCourses.map(({ id, name }) => <li key={id}><bdi>{name}</bdi></li>)}
                </ul>
              </div>
            )}
          </div>
        )}


        {/* Units Capacity Status & Progress Bar */}
        <div className="vh-planner-metrics grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-800">
          <div className="p-3 bg-slate-50/80 dark:bg-slate-850/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">{hasPartialCoverage ? 'واحد گروه‌های قابل مشاهده' : 'مجموع واحدهای انتخابی'}</span>
            <div className="flex items-baseline gap-1.5">
              <span className={`text-xl font-black ${unitsStatusColor}`}>{totalUnits}</span>
                <div className="text-xs text-slate-500 mt-1">{extraUnits > 0 ? `+ ${extraUnits} مازاد` : ''}</div>
              {creditLimits && !hasPartialCoverage && <span className="text-xs text-slate-500">از سقف {creditLimits.max} واحد</span>}
            </div>
          </div>

          <div className="p-3 bg-slate-50/80 dark:bg-slate-850/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">کف و سقف مجاز اخذ</span>
            {creditLimits ? (
              <div className="flex items-baseline gap-1">
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {creditLimits.min} الی {creditLimits.max} واحد
                </span>
                {typeof creditLimits.isSummer === 'boolean' && (
                  <span className="text-[10px] text-slate-500">({creditLimits.isSummer ? 'تابستان' : 'عادی'})</span>
                )}
              </div>
            ) : <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">محدودیت واحد هنوز از سامانه دریافت نشده است.</span>}
          </div>

          <div className="p-3 bg-slate-50/80 dark:bg-slate-850/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">ظرفیت باقیمانده واحد</span>
            <div className="text-xs font-black">
              {capacityRemaining === null ? (
                <span className="text-slate-600 dark:text-slate-300">{hasPartialCoverage ? 'با گزارش ناقص مشخص نیست' : 'هنوز تأیید نشده'}</span>
              ) : capacityRemaining > 0 ? (
                <span className="text-teal-700 dark:text-teal-400">{capacityRemaining} واحد امکان اخذ</span>
              ) : capacityRemaining === 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400">سقف مجاز تکمیل</span>
              ) : (
                <span className="text-rose-600 dark:text-rose-400">{Math.abs(capacityRemaining)} واحد مازاد بر سقف!</span>
              )}
            </div>
          </div>

          <div data-testid="saved-plan-conflict-coverage" className="p-3 bg-slate-50/80 dark:bg-slate-850/60 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">وضعیت تداخل‌ها</span>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {totalConflictsCount > 0 ? (
                <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <AlertTriangle aria-hidden="true" className="w-4 h-4" />
                  {totalConflictsCount} مورد تداخل
                </span>
              ) : hasIncompleteConflictCoverage ? null : selectedOfferings.length < 2 ? (
                <span className="text-slate-600 dark:text-slate-300">گروه کافی برای مقایسه نیست</span>
              ) : examTimeReview.length > 0 ? (
                <span className="text-amber-900 dark:text-amber-200">تداخل قطعی پیدا نشد</span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 aria-hidden="true" className="w-4 h-4" />
                  بدون تداخل
                </span>
              )}
            </div>
            {hasIncompleteConflictCoverage && <p className="mt-1 text-[11px] font-bold text-amber-900 dark:text-amber-200">
              بررسی تداخل کامل نیست
            </p>}
            {unverifiedClassCount > 0 && <p className="mt-1 text-[11px] text-amber-900 dark:text-amber-200">
              {unverifiedClassCount.toLocaleString('fa-IR')} کلاس با روز یا ساعت نامشخص
            </p>}
            {omittedExamCount > 0 && <p className="mt-1 text-[11px] text-amber-900 dark:text-amber-200">
              {omittedExamCount.toLocaleString('fa-IR')} امتحان بدون تاریخ قابل تأیید
            </p>}
            {examTimeReview.length > 0 && <p className="mt-1 text-[11px] font-bold text-amber-900 dark:text-amber-200">
              {examTimeReview.length.toLocaleString('fa-IR')} مورد نیازمند بررسی ساعت امتحان
            </p>}
          </div>
        </div>

        {/* Visual Progress Bar */}
        {creditLimits && !hasPartialCoverage && <div className="space-y-1">
          <div role="progressbar" aria-label="واحدهای انتخابی نسبت به سقف مجاز" aria-valuemin={0} aria-valuemax={creditLimits.max}
            aria-valuenow={Math.max(0, Math.min(totalUnits, creditLimits.max))} aria-valuetext={`${totalUnits} واحد از سقف ${creditLimits.max} واحد`}
            className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
            <div
              className={`h-full transition-all duration-300 ${
                totalUnits < creditLimits.min
                  ? 'bg-amber-500'
                  : totalUnits > creditLimits.max
                  ? 'bg-rose-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, (totalUnits / creditLimits.max) * 100)}%` }}
            />
          </div>
          <div className="vh-planner-credit-labels flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 px-1">
            <span>حداقل مجاز: {creditLimits.min} واحد</span>
            <span>
              {totalUnits < creditLimits.min
                ? `نیاز به ${creditLimits.min - totalUnits} واحد دیگر برای رسیدن به حداقل مجاز`
                : totalUnits > creditLimits.max
                ? `عبور ${totalUnits - creditLimits.max} واحد از سقف مجاز انتخاب واحد`
                : 'تعداد واحدهای انتخابی در محدوده مجاز آموزشی است.'}
            </span>
            <span>حداکثر سقف: {creditLimits.max} واحد</span>
          </div>
        </div>}
      </div>

      {/* Global Conflicts Warning Banner */}
      {totalConflictsCount > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-900 dark:text-rose-200 space-y-2 shadow-xs dc-schedule-print-warning animate-in fade-in">
          <div className="flex items-center gap-2 font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>هشدار تداخلات آموزشی در برنامه انتخابی:</span>
          </div>
          <ul className="text-xs space-y-1 pr-6 list-disc text-rose-800 dark:text-rose-300">
            {lectureConflicts.map((lc, idx) => (
              <li key={`lc-${idx}`}>
                <strong>تداخل کلاسی:</strong> درس «{lc.offering1}» با درس «{lc.offering2}» در روز {lc.day} ساعت <bdi dir="ltr">{lc.time}</bdi>
              </li>
            ))}
            {examConflicts.map((ec, idx) => (
              <li key={`ec-${idx}`}>
                <strong>تداخل دقیق آزمون:</strong> درس «{ec.offering1}» با درس «{ec.offering2}» در تاریخ {ec.date}
              </li>
            ))}
          </ul>
        </div>
      )}

      {examTimeReview.length > 0 && (
        <section aria-label="بررسی زمان امتحان" className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 dc-schedule-print-warning">
          <h3 className="text-xs font-bold">ساعت امتحان‌های هم‌روز رو بررسی کن</h3>
          <ul className="list-disc space-y-1 pr-6 text-xs">
            {examTimeReview.map((exam, index) => <li key={index}>
              <strong>همزمانی تاریخ آزمون:</strong> درس «{exam.offering1}» و درس «{exam.offering2}» در تاریخ {exam.date}
            </li>)}
          </ul>
        </section>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="vh-planner-nav flex flex-wrap items-center gap-2 p-1.5 bg-slate-200/70 dark:bg-slate-800/70 rounded-2xl border border-slate-300/60 dark:border-slate-700/60 print:hidden" role="group" aria-label="نمای برنامهٔ درسی">
        {!hidePriorityTab && <button
          id="tabPlannerPriorities"
          type="button"
          aria-pressed={activePlannerTab === 'priorities'}
          onClick={() => setActivePlannerTab('priorities')}
          className={`min-h-11 min-w-0 flex-1 py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activePlannerTab === 'priorities'
              ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>چینش اولویت دروس و جایگزین‌ها ({plannedCourses.length})</span>
        </button>}

        <button
          id="tabPlannerTimetable"
          type="button"
          aria-pressed={activePlannerTab === 'timetable'}
          onClick={() => setActivePlannerTab('timetable')}
          className={`min-h-11 min-w-0 flex-1 py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activePlannerTab === 'timetable'
              ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarIcon className="w-4 h-4" />
          <span>جدول هفتگی و تداخل‌سنج</span>
          {lectureConflicts.length > 0 && (
            <span className="px-1.5 py-0.2 bg-rose-600 text-white rounded-full text-[10px] font-bold">
              {lectureConflicts.length}
            </span>
          )}
        </button>

        <button
          id="tabPlannerExams"
          type="button"
          aria-pressed={activePlannerTab === 'exams'}
          onClick={() => setActivePlannerTab('exams')}
          className={`min-h-11 min-w-0 flex-1 py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
            activePlannerTab === 'exams'
              ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>تقویم امتحانات</span>
          {examConflicts.length > 0 && (
            <span className="px-1.5 py-0.2 bg-rose-600 text-white rounded-full text-[10px] font-bold">
              {examConflicts.length}
            </span>
          )}
          {examTimeReview.length > 0 && <span
            aria-label={`${examTimeReview.length.toLocaleString('fa-IR')} مورد نیازمند بررسی ساعت امتحان`}
            className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-800 dark:text-amber-50">
            {examTimeReview.length.toLocaleString('fa-IR')}
          </span>}
        </button>
      </div>

      {/* VIEW 1: COURSE PRIORITIES & PLANNED ALTERNATIVES DECK */}
      {activePlannerTab === 'priorities' && (
        <div className="space-y-4">
          {plannedCourses.length === 0 ? (
            <div className="space-y-3 rounded-3xl border border-dashed border-slate-300 bg-liquid-glass p-5 text-center sm:p-8 lg:p-12 dark:border-slate-700">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                <BookOpen className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                برنامه شما خالی است
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                از تب «دروس ارائه‌شده ترم» یا «پیشنهاد هوشمند دروس»، دروس مورد نظر خود را به برنامه اضافه فرمایید تا بتوانید اولویت‌ها و گزینه‌های جایگزین را مدیریت کنید.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {plannedCourses.map((pc, idx) => {
                const primary = pc.selectedOffering;
                const importedCode = primary?.rawCourseCode?.trim() || '';
                const copyCode = importedCode || pc.courseCode?.trim() || '';
                // A plausible code never overrides a blocked/uncertain academic verdict.
                const canCopyCode = Boolean(copyCode && copyCode !== '---' &&
                  !/^DEMO[-_]/i.test(copyCode) &&
                  primary?.canSelect && primary?.isEligible && primary?.overallStatus === 'AVAILABLE');
                const hasConflicts = pc.conflictDetails.length > 0;
                const isAddingFallback = addingFallbackForCourseId === pc.courseId;

                return (
                  <div
                    key={pc.courseId}
                    className={`p-4 sm:p-5 bg-liquid-glass rounded-3xl shadow-xs border transition-all space-y-4 ${
                      hasConflicts
                        ? 'border-rose-300 dark:border-rose-800 bg-rose-50/20 dark:bg-rose-950/10'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    {/* Course Card Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-slate-800">
                      <div className="flex min-w-0 items-center gap-3">
                        {/* Priority Rank Badge */}
                        <div className="flex flex-col items-center justify-center w-8 h-8 rounded-xl bg-teal-700 text-white font-black text-sm shrink-0 shadow-xs">
                          {idx + 1}
                        </div>

                        <div className="min-w-0">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <h4 className="min-w-0 break-words text-sm font-bold text-slate-900 [overflow-wrap:anywhere] dark:text-white">
                              {pc.courseName}
                            </h4>
                            <span className="max-w-full break-all rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              کد <code dir="ltr">{copyCode || 'نامشخص'}</code>
                            </span>
                            {!importedCode && <span className="text-[11px] text-amber-800 dark:text-amber-300">کد کاتالوگ؛ تأییدنشده</span>}
                            <button
                              type="button"
                              disabled={!canCopyCode}
                              onClick={() => void handleCopyCode(copyCode)}
                              aria-label={`کپی کد ${pc.courseName}`}
                              aria-live="polite"
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                              title={!canCopyCode ? 'کد نامعتبر است یا این گروه طبق آخرین تحلیل قابل اخذ نیست؛ وضعیت و کد ارائه را بررسی کنید.' : importedCode ? 'کپی کد واردشده همراه ارائه' : 'کد کاتالوگ رسمی بودن کد ارائه در آموزشیار را تضمین نمی‌کند.'}
                            >
                              {copyFeedback?.code === copyCode && copyFeedback.success ? (
                                <>
                                  <Check aria-hidden="true" className="h-4 w-4" />
                                  کپی شد
                                </>
                              ) : (
                                <>
                                  <Copy aria-hidden="true" className="h-4 w-4" />
                                  {copyFeedback?.code === copyCode && !copyFeedback.success ? 'کپی نشد؛ دستی بردار' : 'کپی کد'}
                                </>
                              )}
                            </button>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                              {pc.units} واحد
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Course Controls: Priority Arrows & Delete */}
                      <div className="flex items-center gap-1.5 self-end sm:self-auto print:hidden">
                        <span className="text-[11px] text-slate-400 pl-1">اولویت اخذ:</span>
                        <button
                          onClick={() => handleMoveCourse(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-all"
                          title="افزایش اولویت درس"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleMoveCourse(idx, 'down')}
                          disabled={idx === plannedCourses.length - 1}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-all"
                          title="کاهش اولویت درس"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

                        <button
                          onClick={() => onToggleScheduleOffering(primary.offeringId)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                          title="حذف کامل این درس از برنامه"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Primary Selected Offering Block */}
                    <div className="p-3.5 bg-teal-50/60 dark:bg-teal-950/30 rounded-2xl border border-teal-200/80 dark:border-teal-950/60 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-teal-700 text-white flex items-center gap-1 shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                            انتخاب اصلی (فعال در برنامه هفتگی)
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            گروه {primary.groupCode}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <span className="flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            {primary.instructor || 'استاد نامشخص'}
                          </span>
                        </div>
                      </div>

                      {/* Primary offering schedule & exam metadata */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400 bg-white/70 dark:bg-slate-900/50 p-2.5 rounded-xl border border-teal-100 dark:border-teal-950">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>
                            زمان کلاس: <strong>{primary.dayOfWeek || '---'}</strong> ساعت{' '}
                            {primary.startTime ? `${primary.startTime} الی ${primary.endTime}` : 'نامشخص'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CalendarIcon className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>
                            تاریخ امتحان: <strong>{primary.examDate || 'اعلام نشده'}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Conflict details for this primary section if any */}
                      {hasConflicts && (
                        <div className="p-2.5 bg-rose-100/80 dark:bg-rose-950/60 rounded-xl border border-rose-300 dark:border-rose-800 text-[11px] text-rose-900 dark:text-rose-200 space-y-1">
                          {pc.conflictDetails.map((cd, cIdx) => (
                            <div key={cIdx} className="flex items-center gap-1.5 font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>{cd}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {pc.examTimeReviewDetails.length > 0 && (
                        <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                          {pc.examTimeReviewDetails.map((detail, index) => <li key={index}>{detail}</li>)}
                        </ul>
                      )}
                    </div>

                    {/* Fallback / Alternative Offerings Section */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-slate-500" />
                          گروه‌های جایگزین و رزرو ({pc.fallbackOfferings.length} گروه)
                        </span>

                        {pc.availableOfferings.length > 0 && (
                          <button
                            onClick={() => setAddingFallbackForCourseId(isAddingFallback ? null : pc.courseId)}
                            className="text-[11px] font-bold text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{isAddingFallback ? 'بستن لیست' : '+ افزودن گروه جایگزین'}</span>
                          </button>
                        )}
                      </div>

                      {/* Fallback list */}
                      {pc.fallbackOfferings.length > 0 ? (
                        <div className="space-y-2">
                          {pc.fallbackOfferings.map((fb, fbIdx) => (
                            <div
                              key={fb.offeringId}
                              className="p-3 bg-slate-50/80 dark:bg-slate-850/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                    جایگزین {fbIdx + 1}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    گروه {fb.groupCode}
                                  </span>
                                  <span className="text-xs text-slate-600 dark:text-slate-400">
                                    (استاد: {fb.instructor || '---'})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3 pr-2">
                                  <span>کلاس: {fb.dayOfWeek} {fb.startTime}-{fb.endTime}</span>
                                  <span>•</span>
                                  <span>امتحان: {fb.examDate || 'نامشخص'}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                                <button
                                  onClick={() => handlePromoteOffering(pc.courseId, fb.offeringId)}
                                  className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-950 text-teal-800 dark:text-teal-300 rounded-xl text-xs font-bold border border-teal-200 dark:border-teal-900 transition-all flex items-center gap-1.5"
                                  title="تبدیل این گروه به انتخاب اول و اصلی"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  <span>تبدیل به انتخاب اصلی</span>
                                </button>

                                {onRemoveFallbackOffering && (
                                  <button
                                    onClick={() => onRemoveFallbackOffering(pc.courseId, fb.offeringId)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                                    title="حذف از جایگزین‌ها"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 italic pr-2">
                          هیچ گروه جایگزینی برای این درس تعیین نشده است. در صورت پر شدن ظرفیت، تعریف گروه جایگزین سرعت شما را در سامانه آموزشیار افزایش می‌دهد.
                        </p>
                      )}

                      {/* Dropdown to add other available groups as fallbacks */}
                      {isAddingFallback && pc.availableOfferings.length > 0 && (
                        <div className="p-3 bg-slate-100/80 dark:bg-slate-800/80 rounded-2xl border border-slate-300 dark:border-slate-700 space-y-2 animate-in fade-in">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                            سایر گروه‌های ارائه‌شده برای این درس:
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {pc.availableOfferings.map((avail) => (
                              <div
                                key={avail.offeringId}
                                className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                              >
                                <div className="text-xs">
                                  <div className="font-bold text-slate-900 dark:text-white">
                                    گروه {avail.groupCode} - {avail.instructor || 'استاد نامشخص'}
                                  </div>
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    {avail.dayOfWeek} {avail.startTime}-{avail.endTime}
                                  </div>
                                </div>
                                <button
                                  onClick={() => {
                                    if (onAddFallbackOffering) {
                                      onAddFallbackOffering(pc.courseId, avail.offeringId);
                                    } else {
                                      onToggleScheduleOffering(avail.offeringId);
                                    }
                                    setAddingFallbackForCourseId(null);
                                  }}
                                  className="px-2.5 py-1 bg-teal-700 text-white rounded-lg text-[11px] font-bold hover:bg-teal-800 shrink-0"
                                >
                                  + افزودن جایگزین
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: FLUID WEEKLY TIMETABLE (07:00–20:00, exact minute positions) */}
      {activePlannerTab === 'timetable' && (
        <div ref={timetableView} className="space-y-4" onBlurCapture={event => {
          if (event.relatedTarget) focusedLastRemoval.current = null;
        }}>
          <div className="vh-planner-view-intro rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 print:hidden">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">جدول پیوسته هفتگی</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
              ساعت کلاس‌ها دقیقه‌ای و آزاد است. در موبایل روز موردنظر را انتخاب کن؛ در نمایشگر بزرگ همهٔ روزهای هفته را یک‌جا می‌بینی.
            </p>
          </div>
          {selectedOfferings.length === 0 ? (
            <div className="vh-planner-empty rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p ref={timetableEmpty} tabIndex={-1} className="text-sm leading-7 text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-slate-200">
                هنوز گروهی به برنامه اضافه نشده است. برای دیدن جدول هفتگی، ابتدا گروه‌های موردنظر را به برنامه اضافه کن.
              </p>
              {onOpenOfferings && <button type="button" onClick={onOpenOfferings} className="vh-planner-discover mt-3 min-h-11 rounded-xl bg-teal-700 px-4 font-bold text-white print:hidden">مشاهدهٔ درس‌های ارائه‌شده</button>}
            </div>
          ) : (
            <FluidWeekTimetable
              entries={selectedOfferings.map(item => ({
                id: item.offeringId,
                title: item.courseName,
                day: item.dayOfWeek,
                start: item.startTime,
                end: item.endTime,
                subtitle: `گروه ${item.groupCode} · ${item.instructor || 'استاد نامشخص'}`,
                conflict: (conflictMap.get(item.offeringId) || []).some(message => message.includes('کلاسی')),
              }))}
              onRemove={removeTimetableOffering}
              removeDisabled={planBusy}
            />
          )}
        </div>
      )}

      {/* VIEW 3: EXAM CALENDAR */}
      {activePlannerTab === 'exams' && (
        <div className="vh-planner-exams">
          <ExamCalendar selectedItems={selectedOfferings} />
          {selectedOfferings.length === 0 && onOpenOfferings && <button type="button" onClick={onOpenOfferings} className="vh-planner-discover mt-3 min-h-11 rounded-xl bg-teal-700 px-4 font-bold text-white print:hidden">مشاهدهٔ درس‌های ارائه‌شده</button>}
        </div>
      )}

      {/* Educationalyar Copy Modal */}
      
    </div>
  );
};
