import { vahedchiLandingPreview, vahedchiProduct } from '../brand/vahedchi-preview';
import {VahedchiProductStudentHeader} from '../brand/VahedchiProductStudentHeader';
import { VahedchiStudentCockpit } from '../brand/VahedchiWorkspaceCockpit';
import { VahedchiStudentSectionBar } from '../brand/VahedchiStudentSectionBar';
import { STUDENT_DEMAND_LIST } from '../domain/student-demand-survey';
import { matchesStudentEvaluationScope, readStudentEvaluationRows, readStudentPlanTerm, type StudentEvaluationScope } from '../domain/student-evaluation-context';
import {workspaceTone} from '../domain/workspace-tone';
import {studentCatalogContextKey} from '../domain/student-course-discovery';
// ============================================================================
// DARSCHYN (درس‌چین) - Student Dashboard
// ============================================================================

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { studentRegistrationViewFromSearch, studentWorkspaceFromSearch, type StudentRegistrationView, type StudentWorkspaceId } from '../utils/student-workspace-navigation';
import { detectPlanConflicts, normalizedExamDay, unverifiedSameDayExam } from '../domain/plan-conflicts';
import {
  UploadCloud,
  Layers,
  Sparkles,
  BookOpen,
  Calendar,
  MessageCircle,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import { createPlanOperationId, planMutationOutcome, planVersionOptions, readPlanVersion, receiptObservation, type PendingPlanOperation } from '../utils/student-plan-version';
import { CourseEligibilityResult, CourseRecommendation, StudentAcademicProfile, AcademicLimitInfo } from '../types';

import { AcademicProfileModal } from './AcademicProfileModal';
import { PassedCoursesManager } from './PassedCoursesManager';
import { StudentHelpCenter } from './StudentHelpCenter';
import { ImportOfferingsModal } from './ImportOfferingsModal';
import { OfferingsList } from './OfferingsList';
import { RecommendationsPanel } from './RecommendationsPanel';
import { SchedulePlanner, type PlannerView } from './SchedulePlanner';
import { FluidWeekTimetable } from './FluidWeekTimetable';
import { ExamCalendar } from './ExamCalendar';
import { DemandWorkspace } from './DemandWorkspace';
import { CourseRegistrationFlow } from './CourseRegistrationFlow';
import { currentPrimaryCoverage, initialRegistrationStage, preserveCoursePrioritiesAfterQueueReorder, promotePrimaryWithFallbacks, selectPrimaryGroup, selectedGroupsByCourse } from '../domain/student-flow-stage';
import { StudentMobileDock } from './StudentMobileDock';
import { StudentWishlistBuilder } from './StudentWishlistBuilder';
import { StudentJourneyStepper, STUDENT_JOURNEY_STEPS } from './StudentJourneyStepper';
import { ContextualHelp } from './ContextualHelp';
import { studentSectionHelp } from '../help/student-sections';

type StudentTab = StudentWorkspaceId;
type StudentEvaluationResponse = {
  report?: { results?: unknown; studentId?: string; termId?: string; curriculumId?: string };
  recommendations?: CourseRecommendation[];
  academicLimits?: AcademicLimitInfo | null;
  context?: { term?: unknown };
};
const invalidEvaluationScope = 'گزارش با پرونده، چارت یا نیمسال فعلی مطابقت ندارد؛ اطلاعات را دوباره دریافت کنید. برنامهٔ ذخیره‌شده تغییر نکرده است.';
const invalidEvaluationRows = 'شناسهٔ گروه‌ها در گزارش ارائه‌ها معتبر نیست؛ اطلاعات را دوباره دریافت کنید. برنامهٔ ذخیره‌شده تغییر نکرده است.';

const studentTabs = [
  // Put the student's primary mobile journey first; all other workspaces
  // remain reachable via the same horizontal nav without a vertical menu.
  { id: 'offerings', label: 'بررسی تطبیقی دروس ارائه‌شده', short: 'گروه‌های ارائه‌شده', icon: Layers },
  { id: 'schedule', label: 'برنامه‌ریز و جدول زمانی', short: 'برنامه من', icon: Calendar },
  { id: 'registration', label: 'انتخاب درس، استاد و صف ثبت', short: 'انتخاب درس و صف ثبت', icon: Zap },
  { id: 'recommendations', label: 'پیشنهاد هوشمند انتخاب واحد', short: 'پیشنهادها', icon: Sparkles },
  { id: 'wishlist', label: 'سبد علاقه‌مندی', short: 'سبد من', icon: BookOpen },
  { id: 'passed', label: 'دروس پاس‌شده', short: 'پاس‌شده‌ها', icon: BookOpen },
  { id: 'demand', label: 'نیازسنجی درس‌های ترم آینده', short: 'نیازسنجی', icon: BookOpen },
  { id: 'support', label: 'پشتیبانی و گزارش خطا', short: 'پشتیبانی', icon: MessageCircle },
] as const;

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const latestLocationKey = useRef(location.key);
  useLayoutEffect(() => { latestLocationKey.current = location.key; }, [location.key]);
  const [searchParams, setSearchParams] = useSearchParams();
  const isBrowserDemo = location.pathname.startsWith('/demo/');
  
  const [profile, setProfile] = useState<StudentAcademicProfile | null>(null);
  const [curriculumId, setCurriculumId] = useState<string | null>(null);
  const [academicLimits, setAcademicLimits] = useState<AcademicLimitInfo | null>(null);
  const [currentTerm, setCurrentTerm] = useState<any>(null);
  const [evaluations, setEvaluations] = useState<CourseEligibilityResult[]>([]);
  const [recommendations, setRecommendations] = useState<CourseRecommendation[]>([]);
  const [demandCourseIds, setDemandCourseIds] = useState<string[]>([]);
  const [demandSurveyAvailable, setDemandSurveyAvailable] = useState(false);
  const [demandHistoryAccessible,setDemandHistoryAccessible]=useState(false);
  const [selectedOfferingIds, setSelectedOfferingIds] = useState<string[]>([]);
  const [coursePriorities, setCoursePriorities] = useState<string[]>([]);
  const [offeringPriorities, setOfferingPriorities] = useState<Record<string, string[]>>({});
  const [wishlistCourseIds, setWishlistCourseIds] = useState<string[]>([]);
  const [journeyStep, setJourneyStep] = useState(0);
  const [registrationStage, setRegistrationStage] = useState<'courses' | 'preferences'>('courses');
  // The planner can unmount while reloading. Own its view at the verified
  // account/term boundary so an uncertain write does not reset the exam tab.
  const [plannerView, setPlannerView] = useState<PlannerView>('timetable');
  const plannerViewOwnerRef = useRef<{ userId: string; termId: string } | null>(null);
  const [journeyReady, setJourneyReady] = useState(false);
  const [journeyBusy, setJourneyBusy] = useState(false);

  const [isProfileModalOpen, setProfileModalOpen] = useState(false);
  const [isImportModalOpen, setImportModalOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<{
    offeringId: string;
    courseName: string;
    messages: string[];
  } | null>(null);
  const [activeTab, setActiveTab] = useState<StudentTab>(() => studentWorkspaceFromSearch(location.search));
  const [loading, setLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [refreshingPlanAnalysis, setRefreshingPlanAnalysis] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planStatus, setPlanStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const planSaving = journeyBusy || planStatus === 'saving';
  const planWritesBlocked = planSaving || loading || refreshingPlanAnalysis || Boolean(loadError);
  const planMutationRef = useRef(false);
  const planVersionRef = useRef<string | null>(null);
  const planScopeRef = useRef<{ userId: string; termId: string } | null>(null);
  const pendingReceiptRef = useRef<PendingPlanOperation | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null);
  const rememberUnconfirmedOperation = (operation: PendingPlanOperation | null) => {
    pendingReceiptRef.current = operation;
    setReceiptNotice(null);
  };
  const makePlanOperation = (version: string | null): PendingPlanOperation | null => {
    const operationId = createPlanOperationId(version);
    const scope = planScopeRef.current;
    return operationId && scope && scope.userId === user?.id ? { ...scope, operationId } : null;
  };
  const registrationStageOwnerRef = useRef<string | null>(null);
  const confirmedReviewReturn = useRef<{ keyboard: boolean; initiatingControl: Element | null } | null>(null);
  const evaluationVersionRef = useRef(0);
  const evaluationScopeRef = useRef<StudentEvaluationScope | null>(null);
  const pendingPlanAnalysisRef = useRef<number | null>(null);
  const retryPlanAnalysisRef = useRef<string[] | null>(null);
  const tabButtonsRef = useRef<Partial<Record<StudentTab, HTMLButtonElement | null>>>({});
  const tabStripRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const journeyHeadingRef = useRef<HTMLHeadingElement>(null);
  const conflictDialogRef = useRef<HTMLDivElement>(null);
  const conflictCancelRef = useRef<HTMLButtonElement>(null);
  const clearDialogRef = useRef<HTMLDivElement>(null);
  const clearCancelRef = useRef<HTMLButtonElement>(null);
  const conflictOpen = Boolean(conflictWarning);

  // An academic warning must stay usable when the browser is zoomed or a
  // keyboard is attached: lock underlying scroll and contain keyboard focus.
  useEffect(() => {
    if (!conflictOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    conflictCancelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Keep the warning visible until the pending server write finishes.
        if (!planMutationRef.current) {
          event.preventDefault();
          setConflictWarning(null);
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const actions = conflictDialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])');
      if (!actions?.length) return;
      const first = actions[0], last = actions[actions.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = oldOverflow;
      previousFocus?.focus();
    };
  }, [conflictOpen]);

  // Replace blocking native confirm() with a keyboard-accessible in-app
  // confirmation. Closing never discards an in-flight server write.
  useEffect(() => {
    if (!clearConfirmOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    clearCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!planMutationRef.current) {
          event.preventDefault();
          setClearConfirmOpen(false);
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = clearDialogRef.current?.querySelectorAll('button:not([disabled])');
      const first = focusable?.item(0) as HTMLButtonElement | null;
      const last = focusable?.item((focusable?.length ?? 0) - 1) as HTMLButtonElement | null;
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = oldOverflow;
      if (previousFocus?.isConnected && previousFocus !== document.body) previousFocus.focus();
      else workspaceRef.current?.focus({ preventScroll: true });
    };
  }, [clearConfirmOpen]);

  // Only scroll the desktop tab strip itself. scrollIntoView() on the tab
  // accidentally scrolled the WHOLE document when students switched tabs.
  useEffect(() => {
    const button = tabButtonsRef.current[activeTab];
    const strip = tabStripRef.current;
    if (!button || !strip) return;
    const bounds = button.getBoundingClientRect();
    const area = strip.getBoundingClientRect();
    const delta = bounds.right > area.right ? bounds.right - area.right
      : bounds.left < area.left ? bounds.left - area.left : 0;
    if (Math.abs(delta) > 1) strip.scrollBy({ left: delta, behavior: 'auto' });
  }, [activeTab]);

  const registrationView = studentRegistrationViewFromSearch(searchParams);
  const reviewingWeek = journeyReady && activeTab === 'registration' &&
    ((journeyStep === 5 && registrationView === 'week') || (journeyStep === 6 && registrationView === 'confirmed-week'));
  const canEditConfirmedCourses = journeyReady && (journeyStep === 5 || journeyStep === 6);
  const editingConfirmedCourses = canEditConfirmedCourses && activeTab === 'registration' && registrationView === 'courses';

  useLayoutEffect(() => {
    const pending = confirmedReviewReturn.current;
    if (!pending || reviewingWeek) return;
    confirmedReviewReturn.current = null;
    if (activeTab !== 'registration' || journeyStep !== 6 || editingConfirmedCourses) return;
    const target = document.getElementById('registration-queue-list') ?? journeyHeadingRef.current;
    if (pending.keyboard && (document.activeElement === document.body || document.activeElement === pending.initiatingControl)) {
      target?.focus();
    } else if (!pending.keyboard) {
      target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [activeTab, editingConfirmedCourses, journeyStep, reviewingWeek]);
  const navigateWorkspace = (tab: StudentTab, replace = false, view?: StudentRegistrationView) => {
    const review = tab === 'registration' && (view === 'week' || view === 'confirmed-week') ? view : null;
    const edit = tab === 'registration' && view === 'courses' ? 'courses' : null;
    setActiveTab(tab);
    if (searchParams.get('tab') !== tab || searchParams.get('review') !== review || searchParams.get('edit') !== edit) {
      setSearchParams(previous => {
        const next = new URLSearchParams(previous);
        next.set('tab', tab);
        if (review) next.set('review', review);
        else next.delete('review');
        if (edit) next.set('edit', edit);
        else next.delete('edit');
        return next;
      }, { replace });
    }
  };
  const openRegistrationCourses = () => {
    if (canEditConfirmedCourses) {
      navigateWorkspace('registration', false, 'courses');
    } else {
      setRegistrationStage('courses');
      navigateWorkspace('registration');
    }
  };

  // The browser back button and PWA shortcut links control the same student tab.
  useEffect(() => {
    setActiveTab(studentWorkspaceFromSearch(location.search));
  }, [location.search]);

  const selectMobileWorkspace = (tab: StudentTab) => {
    navigateWorkspace(tab);
    // A deliberate bottom-dock action should reveal the selected content
    // above the dock instead of leaving the student at a distant scroll point.
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      workspaceRef.current?.focus({ preventScroll: true });
    });
  };

  const stageDestination: StudentTab[] = ['offerings', 'passed', 'offerings', 'registration', 'registration', 'registration', 'registration'];
  const updateJourney = async (next: number, restoreKeyboardFocus: boolean) => {
    if (!journeyReady || planWritesBlocked || planMutationRef.current || pendingPlanAnalysisRef.current !== null ||
        !user || next < 0 || next > 6) return;
    const version = evaluationVersionRef.current;
    const initiatingLocationKey = latestLocationKey.current;
    const initiatingControl = restoreKeyboardFocus ? document.activeElement : null;
    const showConfirmedStep = () => {
      navigateWorkspace(stageDestination[next]);
      if (next !== 6 && !restoreKeyboardFocus) return;
      requestAnimationFrame(() => {
        if (version !== evaluationVersionRef.current) return;
        const active = document.activeElement;
        const canRestoreFocus = restoreKeyboardFocus && (active === document.body || active === initiatingControl);
        const queue = next === 6 ? document.getElementById('registration-queue-list') : null;
        if (queue && (!restoreKeyboardFocus || canRestoreFocus)) {
          queue.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
        if (canRestoreFocus) (queue ?? journeyHeadingRef.current)?.focus({ preventScroll: true });
      });
    };
    const destinationStage = initialRegistrationStage(next, wishlistCourseIds.length);
    if (next === journeyStep) {
      // Reopening server-confirmed progress is navigation, not a plan mutation.
      const needsRegistrationStage = next >= 4 && registrationStage !== destinationStage;
      if (activeTab === stageDestination[next] && !needsRegistrationStage && !searchParams.has('review') && !searchParams.has('edit')) return;
      if (needsRegistrationStage) setRegistrationStage(destinationStage);
      showConfirmedStep();
      return;
    }
    // Guided progress is stored on the same plan as selected groups and priorities.
    planMutationRef.current = true;
    const expectedPlanVersion = planVersionRef.current;
    const operation = makePlanOperation(expectedPlanVersion);
    setReceiptNotice(null);
    const unconfirmed = () => {
      if (version !== evaluationVersionRef.current) return;
      retryPlanAnalysisRef.current = null;
      rememberUnconfirmedOperation(operation);
      setLoadError('نتیجهٔ ثبت مرحله تأیید نشد. مرحلهٔ ذخیره‌شده را دوباره دریافت کنید؛ درخواست ثبت تکرار نمی‌شود.');
    };
    setJourneyBusy(true);
    setPlanStatus('idle');
    setPlanError(null);
    try {
      const res = await apiRequest<{ step: number }>('/api/student/journey', {
        method: 'PUT', body: JSON.stringify({ step: next }), ...planVersionOptions(expectedPlanVersion, operation?.operationId ?? null),
      });
      if (version !== evaluationVersionRef.current) return;
      if (!res.success || res.data?.step !== next) { unconfirmed(); return; }
      if (planMutationOutcome(res, expectedPlanVersion) !== 'accepted') { unconfirmed(); return; }
      planVersionRef.current = readPlanVersion(res.planVersion);
      setJourneyStep(next);
      if (next >= 4) setRegistrationStage(destinationStage);
      // Commit the confirmed step, but do not override newer navigation.
      if (latestLocationKey.current !== initiatingLocationKey) return;
      showConfirmedStep();
    } catch {
      unconfirmed();
    } finally {
      planMutationRef.current = false;
      setJourneyBusy(false);
    }
  };

  const reviewWeeklyPlan = (open: boolean, restoreKeyboardFocus: boolean) => {
    if ((journeyStep !== 5 && journeyStep !== 6) || !journeyReady || planWritesBlocked || planMutationRef.current ||
        (open && readyPrimaryCount === 0)) return;
    const initiatingControl = document.activeElement;
    const returningToQueue = journeyStep === 6 && !open;
    if (returningToQueue) confirmedReviewReturn.current = { keyboard: restoreKeyboardFocus, initiatingControl };
    setRegistrationStage('preferences');
    navigateWorkspace('registration', false, open ? (journeyStep === 6 ? 'confirmed-week' : 'week') : undefined);
    if (returningToQueue) return;
    requestAnimationFrame(() => {
      if (restoreKeyboardFocus && (document.activeElement === document.body || document.activeElement === initiatingControl)) {
        journeyHeadingRef.current?.focus();
      } else if (!restoreKeyboardFocus) journeyHeadingRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  };

  const saveWishlist = async (ids: string[]): Promise<boolean> => {
    // Both wishlist surfaces edit the same saved plan. A local child lock
    // disappears when navigating away, so serialize at the dashboard boundary.
    const saved = await runPlanMutation(operationId => apiRequest('/api/student/wishlist', {
      method: 'PUT', body: JSON.stringify({ courseIds: ids }), ...planVersionOptions(planVersionRef.current, operationId),
    }));
    if (saved) setWishlistCourseIds(ids);
    return saved;
  };

  // When arriving from the account dashboard without a specific deep link, resume
  // the saved onboarding step. Explicit PWA shortcuts/manual tabs keep their URL.
  useEffect(() => {
    if (!isBrowserDemo && journeyReady && journeyStep > 0 && !searchParams.has('tab')) {
      navigateWorkspace(stageDestination[journeyStep], true);
    }
  }, [journeyReady, journeyStep, isBrowserDemo, location.search]);

  const fetchDashboardData = async () => {
    const version = ++evaluationVersionRef.current;
    planVersionRef.current = null;
    planScopeRef.current = null;
    setReceiptNotice(null);
    if (pendingReceiptRef.current?.userId !== user?.id) pendingReceiptRef.current = null;
    setPlanError(null);
    setPlanStatus('idle');
    pendingPlanAnalysisRef.current = null;
    retryPlanAnalysisRef.current = null;
    evaluationScopeRef.current = null;
    setRefreshingPlanAnalysis(false);
    setLoading(true);
    setJourneyReady(false);
    setLoadError(null);
    // Never carry a prior student's selection or private academic summary into
    // a newly authenticated student's workspace while requests are pending.
    if (profile?.userId && profile.userId !== user?.id) {
      setProfile(null);
      setCurriculumId(null);
      setAcademicLimits(null);
      setCurrentTerm(null);
      setEvaluations([]);
      setRecommendations([]);
      setSelectedOfferingIds([]);
      setCoursePriorities([]);
      setOfferingPriorities({});
      setWishlistCourseIds([]);
      setJourneyStep(0);
      setRegistrationStage('courses');
      registrationStageOwnerRef.current = null;
    }
    try {
      // Resolve saved selections before calculating eligibility on reload.
      const [profileRes, planRes] = await Promise.all([
        apiRequest<{ profile: StudentAcademicProfile; curriculum?: { id: string } | null }>('/api/student/profile'),
        apiRequest<{ userId?: string; termId?: string; selectedOfferingIds?: string[]; coursePriorities?: string[] | Record<string, number>; offeringPriorities?: Record<string, string[]>; wishlistCourseIds?: string[]; journeyStep?: number }>('/api/student/plan'),
      ]);
      if (version !== evaluationVersionRef.current) return;
      if (profileRes.success && profileRes.data?.profile === null) {
        // A new student's account has no academic affiliation until they
        // submit it. Show step zero, not a fake chart or a network-error state.
        setProfile(null);
        setCurriculumId(null);
        setSelectedOfferingIds([]);
        setCoursePriorities([]);
        setOfferingPriorities({});
        setWishlistCourseIds([]);
        setJourneyStep(0);
        setRegistrationStage('courses');
        registrationStageOwnerRef.current = null;
        setJourneyReady(true);
        setEvaluations([]);
        setRecommendations([]);
        setAcademicLimits(null);
        setCurrentTerm(null);
        setPlanError(null);
        setLoadError(null);
        return;
      }
      // Both responses are required before evaluating a plan. Never silently
      // use an old browser selection if the persisted plan request failed.
      const savedTermId = readStudentPlanTerm(planRes.data, user?.id ?? '', profileRes.data?.profile?.currentTermId);
      if (!profileRes.success || !profileRes.data?.profile || profileRes.data.profile.userId !== user?.id ||
          !planRes.success || !planRes.data || !savedTermId ||
          !Array.isArray(planRes.data.selectedOfferingIds)) {
        setProfile(null);
        setCurriculumId(null);
        setSelectedOfferingIds([]);
        setCoursePriorities([]);
        setOfferingPriorities({});
        setWishlistCourseIds([]);
        setJourneyStep(0);
        setEvaluations([]);
        setRecommendations([]);
        setAcademicLimits(null);
        setCurrentTerm(null);
        setLoadError(!profileRes.success || !profileRes.data?.profile || profileRes.data.profile.userId !== user?.id
          ? profileRes.error || 'پرونده تحصیلی دریافت نشد؛ پیش‌نمایش موقتاً خالی است.'
          : planRes.error || 'برنامه ذخیره‌شده دریافت نشد؛ اطلاعات حساب حذف نشده‌اند. دوباره تلاش کنید.');
        return;
      }
      planVersionRef.current = readPlanVersion(planRes.planVersion);
      if (planRes.planVersion !== undefined && planVersionRef.current === null) {
        setLoadError('نسخهٔ برنامه قابل تأیید نیست؛ اطلاعات را دوباره دریافت کنید.');
        return;
      }
      const verifiedPlanScope = { userId: profileRes.data.profile.userId, termId: savedTermId };
      const previousPlannerOwner = plannerViewOwnerRef.current;
      if (!previousPlannerOwner || previousPlannerOwner.userId !== verifiedPlanScope.userId ||
          previousPlannerOwner.termId !== verifiedPlanScope.termId) {
        setPlannerView('timetable');
        plannerViewOwnerRef.current = verifiedPlanScope;
      }
      planScopeRef.current = verifiedPlanScope;
      const pending = pendingReceiptRef.current;
      if (pending && pending.userId === user?.id && pending.termId === savedTermId) {
        const observed = await apiRequest('/api/student/plan/receipts/' + pending.operationId);
        if (version !== evaluationVersionRef.current) return;
        const observation = observed.success ? receiptObservation(observed.data, pending) : 'unavailable';
        setReceiptNotice(observation === 'observed'
          ? 'رسید عملیات قبلی در داده‌های فعلی سرور مشاهده شد؛ وضعیت فعلی برنامه را بررسی کنید.'
          : observation === 'missing'
            ? 'رسید عملیات قبلی پیدا نشد؛ این به معنی ثبت‌نشدن قطعی نیست. برنامه فعلی را بررسی کنید.'
            : 'رسید عملیات قبلی قابل بررسی نبود؛ درخواست تکرار نشده است.');
        if (observation !== 'unavailable') pendingReceiptRef.current = null;
      } else if (pending) {
        pendingReceiptRef.current = null;
      }
      setProfile(profileRes.data.profile);
      const chosenIds = Array.isArray(planRes.data.wishlistCourseIds) ? planRes.data.wishlistCourseIds : [];
      setWishlistCourseIds(chosenIds);
      const savedStep = Number.isInteger(planRes.data.journeyStep) && planRes.data.journeyStep! >= 0 && planRes.data.journeyStep! <= 6
        ? planRes.data.journeyStep! : planRes.data.selectedOfferingIds.length > 0 ? 6 : 0;
      const confirmedStep = savedStep === 3 ? 4 : savedStep;
      setJourneyStep(confirmedStep);
      // Preserve same-step edits, but follow a newly confirmed persisted step
      // when a read recovers a successful write whose receipt was lost.
      const stageContext = [profileRes.data.profile.userId, profileRes.data.profile.currentTermId,
        profileRes.data.curriculum?.id || 'none'].join('|');
      if (registrationStageOwnerRef.current !== stageContext || confirmedStep !== journeyStep) {
        setRegistrationStage(initialRegistrationStage(confirmedStep, chosenIds.length));
        registrationStageOwnerRef.current = stageContext;
      }
      setJourneyReady(true);
      const chartId = profileRes.data.curriculum?.id || null;
      setCurriculumId(chartId);
      const expectedScope = chartId ? { studentId: profileRes.data.profile.userId, termId: savedTermId, curriculumId: chartId } : null;
      evaluationScopeRef.current = expectedScope;
      const planned = planRes.data.selectedOfferingIds;
      setSelectedOfferingIds(planned);
      const priorities = planRes.data.coursePriorities;
      if (Array.isArray(priorities)) setCoursePriorities(priorities);
      else if (priorities && typeof priorities === 'object') {
        setCoursePriorities(Object.keys(priorities).sort((x, y) => priorities[x] - priorities[y]));
      } else setCoursePriorities([]);
      setOfferingPriorities(planRes.data.offeringPriorities &&
        typeof planRes.data.offeringPriorities === 'object' ? planRes.data.offeringPriorities : {});

      const evalRes = await apiRequest<StudentEvaluationResponse>('/api/eligibility/evaluate', {
        method: 'POST', body: JSON.stringify({ plannedCourseIds: planned }),
      });
      if (version !== evaluationVersionRef.current) return;
      const scopeMatches = matchesStudentEvaluationScope(evalRes.data, expectedScope);
      const rows = scopeMatches ? readStudentEvaluationRows(evalRes.data?.report?.results) : null;
      if (evalRes.success && evalRes.data && rows !== null) {
        setEvaluations(rows);
        setRecommendations(evalRes.data.recommendations || []);
        // Absence is not permission to retain an earlier student's limits or
        // a previous evaluation's academic term.
        setAcademicLimits(evalRes.data.academicLimits ?? null);
        setCurrentTerm(evalRes.data.context?.term ?? null);
      } else {
        setEvaluations([]);
        setRecommendations([]);
        setAcademicLimits(null);
        setCurrentTerm(null);
        setLoadError(evalRes.success ? (scopeMatches ? invalidEvaluationRows : invalidEvaluationScope) : evalRes.error || 'تحلیل دروس ارائه‌شده در دسترس نیست؛ تا دریافت مجدد امکان ویرایش برنامه غیرفعال است.');
      }
    } catch {
      if (version === evaluationVersionRef.current) {
        setEvaluations([]);
        setRecommendations([]);
        setAcademicLimits(null);
        setCurrentTerm(null);
        setLoadError('ارتباط با سامانه برقرار نشد؛ پیش از تغییر برنامه، اطلاعات را دوباره دریافت کنید.');
      }
    } finally {
      if (version === evaluationVersionRef.current) {
        setLoading(false);
        setInitialLoadComplete(true);
      }
    }
  };

  useEffect(() => {
    if (user && user.roles?.includes('student')) void fetchDashboardData();
  }, [user]);

  useEffect(() => {
    if (!user?.id || !user.roles.includes('student')) return;
    let mounted = true;
    const loadDemandHints = async () => {
      const surveys = await apiRequest<{id:string;status:string;canRespond?:boolean}[]>(STUDENT_DEMAND_LIST);
      const accessible=surveys.success&&Array.isArray(surveys.data)?surveys.data:[];
      const open=accessible.find(item=>item.canRespond===true&&item.status==='OPEN');
      if (!mounted) return;
      setDemandHistoryAccessible(accessible.length>0);
      setDemandSurveyAvailable(!!open);
      if (!open) { setDemandCourseIds([]); return; }
      const prior = await apiRequest<{courseIds:string[]} | null>(`/api/demand/surveys/${open.id}/response`);
      if (mounted) setDemandCourseIds(prior.data?.courseIds || []);
    };
    void loadDemandHints();
    return () => { mounted = false; };
  }, [user?.id, activeTab]);

  useEffect(() => {
    if (!user?.id || !user.roles.includes('student')) return;
    let mounted=true;
    const checkActivation = async () => {
      const list=await apiRequest<{id:string;status:string;canRespond?:boolean}[]>(STUDENT_DEMAND_LIST);
      if(!mounted)return;
      const accessible=list.success&&Array.isArray(list.data)?list.data:[];
      setDemandHistoryAccessible(accessible.length>0);
      setDemandSurveyAvailable(accessible.some(s=>s.canRespond===true&&s.status==='OPEN'));
    };
    window.addEventListener('focus', checkActivation);
    return () => {mounted=false;window.removeEventListener('focus', checkActivation);};
  }, [user?.id]);

  // A direct demand link remains usable while loading, during an outage,
  // and after the last open survey closes. The workspace owns access checks.

  // Serialize plan writes: simultaneous controls must never overwrite a newer plan.
  const runPlanMutation = async (request: (operationId: string | null) => Promise<{ success: boolean; error?: string; code?: string; planVersion?: string }>) => {
    if (pendingPlanAnalysisRef.current !== null) return false;
    if (loading || loadError) {
      setPlanError('برنامه هنوز به‌طور معتبر بارگذاری نشده است. ابتدا دریافت دوباره اطلاعات را انجام دهید.');
      return false;
    }
    if (planMutationRef.current) {
      setPlanError('تغییر قبلی هنوز در حال ثبت است. پس از پایان ذخیره‌سازی دوباره تلاش کنید.');
      return false;
    }
    planMutationRef.current = true;
    const expectedPlanVersion = planVersionRef.current;
    const operation = makePlanOperation(expectedPlanVersion);
    setReceiptNotice(null);
    const evaluationVersion = evaluationVersionRef.current;
    const requireReload = () => {
      rememberUnconfirmedOperation(operation);
      retryPlanAnalysisRef.current = null;
      const message = 'وضعیت نهایی برنامه قابل تأیید نیست یا در نشست دیگری تغییر کرده است؛ اطلاعات را دوباره دریافت کنید. درخواست به‌صورت خودکار تکرار نمی‌شود.';
      setLoadError(message);
      setPlanError(message);
      setPlanStatus('error');
    };
    setPlanStatus('saving');
    setPlanError(null);
    try {
      const response = await request(operation?.operationId ?? null);
      if (evaluationVersion !== evaluationVersionRef.current) return false;
      const outcome = planMutationOutcome(response, expectedPlanVersion);
      if (outcome === 'reload') { requireReload(); return false; }
      if (!response.success) {
        setPlanStatus('error');
        setPlanError(response.error || 'تغییر برنامه ذخیره نشد. برنامه قبلی حفظ شده است.');
        return false;
      }
      planVersionRef.current = readPlanVersion(response.planVersion);
      setPlanError(null);
      setPlanStatus('saved');
      return true;
    } catch {
      if (evaluationVersion !== evaluationVersionRef.current) return false;
      if (expectedPlanVersion !== null) { requireReload(); return false; }
      setPlanStatus('error');
      setPlanError('ارتباط هنگام ذخیره‌سازی برقرار نشد. برنامه قبلی حفظ شده است.');
      return false;
    } finally {
      planMutationRef.current = false;
    }
  };

  // Backend PUT supports partial updates; do not overwrite or revalidate unrelated state.
  const syncPlanToServer = (changes: {
    selectedOfferingIds?: string[];
    coursePriorities?: string[];
    offeringPriorities?: Record<string, string[]>;
  }) => runPlanMutation(operationId => apiRequest('/api/student/plan', {
    method: 'PUT', body: JSON.stringify(changes), ...planVersionOptions(planVersionRef.current, operationId),
  }));

  // The visible queue omits courses without a primary; keep their priorities.
  const handleReorderCourses = async (newCourseOrder: string[]): Promise<boolean> => {
    const complete = preserveCoursePrioritiesAfterQueueReorder(wishlistCourseIds, coursePriorities, newCourseOrder);
    const saved = await syncPlanToServer({ coursePriorities: complete });
    if (saved) setCoursePriorities(complete);
    return saved;
  };

  // Resolve only the requested course; never infer a primary from saved-array order.
  const handleSelectPrimaryOffering = async (courseId: string, offeringId: string) => {
    if(planWritesBlocked)return;
    const selection=selectPrimaryGroup(courseId,offeringId,selectedOfferingIds,evaluations,offeringPriorities[courseId]||[]);
    if(!selection)return;
    const {selectedOfferingIds:newSelected,offeringPriority}=selection;
    const newOfferingPriorities={...offeringPriorities,[courseId]:offeringPriority};
    if(await syncPlanToServer({selectedOfferingIds:newSelected,offeringPriorities:newOfferingPriorities})){
      setSelectedOfferingIds(newSelected);
      setOfferingPriorities(newOfferingPriorities);
      void refreshConfirmedPlanAnalysis(newSelected);
    }
  };

  async function previewSuggestedSchedule(plannedIds: string[]): Promise<CourseEligibilityResult[]> {
    const expectedScope = evaluationScopeRef.current;
    if (planWritesBlocked || !expectedScope || plannedIds.length > 100) {
      throw new Error('Current academic context does not allow preview');
    }
    const version = evaluationVersionRef.current;
    // The existing eligibility POST is read-only. Keep these hypothetical
    // results separate from saved-plan analysis and manual registration.
    const response = await apiRequest<StudentEvaluationResponse>('/api/eligibility/evaluate', {
      method: 'POST', body: JSON.stringify({ plannedCourseIds: plannedIds }),
    });
    const report = response.data?.report;
    const rows = readStudentEvaluationRows(report?.results);
    if (!response.success || !rows || version !== evaluationVersionRef.current ||
        !matchesStudentEvaluationScope(response.data, expectedScope)) {
      throw new Error('The preview did not match the current academic context');
    }
    return rows;
  }

  // A complete schedule is committed as ONE atomic server-validated plan.
  // Older selections outside the current basket are never silently deleted.
  const handleApplySuggestedSchedule = async (ids: string[], previewRows?: CourseEligibilityResult[]): Promise<boolean> => {
    if (planWritesBlocked) return false;
    const chosen=new Set(wishlistCourseIds);
    const proposalRows=previewRows??evaluations;
    const proposals=ids.map(id=>proposalRows.find(item=>item.offeringId===id));
    if(proposals.length!==chosen.size || proposals.some(item=>!item||
      !chosen.has(item.courseId)||!item.canSelect||!item.isEligible||item.overallStatus!=='AVAILABLE')||
      new Set(proposals.map(item=>item!.courseId)).size!==chosen.size) {
      setPlanError('پیشنهاد کامل و مجاز نیست؛ گروه‌های دروس را دوباره بررسی کن.');
      setPlanStatus('error');return false;
    }
    const retained=selectedOfferingIds.filter(id=>{
      const current=evaluations.find(item=>item.offeringId===id);
      return !current||!chosen.has(current.courseId);
    });
    const newSelected=[...new Set([...retained,...ids])];
    const newPriorities={...offeringPriorities};
    const previousGroups=selectedGroupsByCourse(selectedOfferingIds,evaluations);
    for(const item of proposals){
      const courseId=item!.courseId;
      const previous=previousGroups.get(courseId)??[];
      newPriorities[courseId]=promotePrimaryWithFallbacks(item!.offeringId,previous[0]?.offeringId,[...previous.slice(1).map(row=>row.offeringId),...(newPriorities[courseId]||[])]);
    }
    if(!await syncPlanToServer({
      selectedOfferingIds:newSelected,offeringPriorities:newPriorities,
    }))return false;
    setSelectedOfferingIds(newSelected);setOfferingPriorities(newPriorities);
    void refreshConfirmedPlanAnalysis(newSelected);
    return true;
  };

  // Add a fallback offering for a course
  const handleAddFallbackOffering = async (courseId: string, offeringId: string) => {
    const currentCourseOfferings = offeringPriorities[courseId] || [];
    if (currentCourseOfferings.includes(offeringId)) return;

    const newOfferingPriorities = {
      ...offeringPriorities,
      [courseId]: [...currentCourseOfferings, offeringId],
    };
    if (await syncPlanToServer({ offeringPriorities:newOfferingPriorities })) {
      setOfferingPriorities(newOfferingPriorities);
    }
  };

  // Remove a fallback offering from a course
  const handleRemoveFallbackOffering = async (courseId: string, offeringId: string) => {
    const currentCourseOfferings = offeringPriorities[courseId] || [];
    const newOfferingPriorities = {
      ...offeringPriorities,
      [courseId]: currentCourseOfferings.filter((id) => id !== offeringId),
    };
    if (await syncPlanToServer({ offeringPriorities:newOfferingPriorities })) {
      setOfferingPriorities(newOfferingPriorities);
    }
  };

  // One persisted preference list per course: instructor first, alternates next.
  const handleReorderAlternatives = async (courseId: string, ids: string[]) => {
    const saved=selectedGroupsByCourse(selectedOfferingIds,evaluations).get(courseId)??[];
    if(saved.length>1)return;
    const known = new Set(evaluations.filter(item => item.courseId === courseId).map(item => item.offeringId));
    const primary = saved[0]?.offeringId;
    const reordered = [...new Set(ids)].filter(id => known.has(id));
    const next = {
      ...offeringPriorities,
      [courseId]: [...(primary ? [primary] : []), ...reordered.filter(id => id !== primary)],
    };
    if (await syncPlanToServer({ offeringPriorities:next })) setOfferingPriorities(next);
  };

  // Calculate schedule conflicts
  const selectedItems = evaluations.filter((e) => selectedOfferingIds.includes(e.offeringId));
  const ambiguousSelectedCourses=[...selectedGroupsByCourse(selectedOfferingIds,evaluations).entries()].filter(([,groups])=>groups.length>1).map(([courseId])=>courseId);
  const prerequisiteConflicts = selectedItems.filter(item => item.missingPrerequisites && item.missingPrerequisites.length > 0);
  const selectedLookup = new Map(selectedItems.map(item => [item.offeringId, item]));
  const readyPrimaryCount = currentPrimaryCoverage(wishlistCourseIds, selectedOfferingIds, evaluations).ready;
  const detectedConflicts = detectPlanConflicts(selectedItems.map(item => ({
    id: item.offeringId, courseId: item.courseId,
    dayOfWeek: item.dayOfWeek, startTime: item.startTime,
    endTime: item.endTime, examDate: item.examDate,
  })));
  const classConflictOfferings = new Set(detectedConflicts.filter(conflict => conflict.kind === 'CLASS')
    .flatMap(conflict => conflict.offeringIds));
  const timeConflicts = detectedConflicts.flatMap(conflict => {
    const first = selectedLookup.get(conflict.offeringIds[0]);
    const second = selectedLookup.get(conflict.offeringIds[1]);
    if (!first || !second) return [];
    return [{
      offering1: first.courseName, offering2: second.courseName,
      kind: conflict.kind,
      day: conflict.kind === 'EXAM'
        ? normalizedExamDay(first.examDate) || 'نامشخص'
        : first.dayOfWeek,
    }];
  });

  const confirmToggleScheduleOffering = async (offeringId: string) => {
    const isAdding = !selectedOfferingIds.includes(offeringId);
    const newSelected = isAdding
      ? [...selectedOfferingIds, offeringId]
      : selectedOfferingIds.filter(id => id !== offeringId);

    // Backend authorization/eligibility is authoritative; do not optimistically
    // render an offering the API may reject.
    let acceptedSelectedIds = newSelected;
    let acceptedPriorities: Record<string, string[]> | undefined;
    const saved = await runPlanMutation(async operationId => {
      const response = await apiRequest<{
        selectedOfferingIds?: string[];
        plan?: { offeringPriorities?: Record<string, string[]> };
        offeringPriorities?: Record<string, string[]>;
      }>('/api/student/plan/select', {
        method: 'POST',
        body: JSON.stringify({ offeringId, action: isAdding ? 'add' : 'remove' }),
        ...planVersionOptions(planVersionRef.current, operationId),
      });
      if (response.success) {
        if (planVersionRef.current !== null && !Array.isArray(response.data?.selectedOfferingIds)) {
          return { success: false, code: 'PLAN_WRITE_UNCONFIRMED' };
        }
        if (Array.isArray(response.data?.selectedOfferingIds)) {
          acceptedSelectedIds = response.data.selectedOfferingIds;
        }
        acceptedPriorities = response.data?.plan?.offeringPriorities || response.data?.offeringPriorities;
      }
      return response;
    });
    if (!saved) return;

    setSelectedOfferingIds(acceptedSelectedIds);
    if (acceptedPriorities) setOfferingPriorities(acceptedPriorities);
    setConflictWarning(null);
    await refreshConfirmedPlanAnalysis(acceptedSelectedIds);
  };

  function retryRegistrationCoverage() {
    if (planWritesBlocked || planMutationRef.current || pendingPlanAnalysisRef.current !== null ||
        !evaluationScopeRef.current || !selectedOfferingIds.length) return;
    void refreshConfirmedPlanAnalysis(selectedOfferingIds, 'تحلیل گروه‌ها در دسترس نیست؛ انتخاب‌های ذخیره‌شده تغییر نکردند.');
  }

  async function refreshConfirmedPlanAnalysis(acceptedSelectedIds: string[], fallbackError?: string) {
    // Keep the confirmed plan, but never let a second mutation use analysis
    // calculated before this save. Keep the current workspace and controls mounted.
    const expectedScope = evaluationScopeRef.current;
    const version = ++evaluationVersionRef.current;
    pendingPlanAnalysisRef.current = version;
    setRefreshingPlanAnalysis(true);
    const unavailable = (message?: string) => {
      retryPlanAnalysisRef.current = acceptedSelectedIds;
      setEvaluations([]);
      setRecommendations([]);
      setAcademicLimits(null);
      setCurrentTerm(null);
      setLoadError(message || fallbackError || 'تغییر برنامه ثبت شد؛ تحلیل جدید در دسترس نیست. اطلاعات را دوباره دریافت کنید.');
    };
    try {
      const evalRes = await apiRequest<StudentEvaluationResponse>('/api/eligibility/evaluate', {
        method: 'POST',
        body: JSON.stringify({ plannedCourseIds: acceptedSelectedIds }),
      });
      if (version !== evaluationVersionRef.current) return;
      const scopeMatches = matchesStudentEvaluationScope(evalRes.data, expectedScope);
      const rows = scopeMatches ? readStudentEvaluationRows(evalRes.data?.report?.results) : null;
      if (evalRes.success && evalRes.data && rows !== null) {
        setEvaluations(rows);
        setRecommendations(evalRes.data.recommendations || []);
        setAcademicLimits(evalRes.data.academicLimits ?? null);
        setCurrentTerm(evalRes.data.context?.term ?? null);
        retryPlanAnalysisRef.current = null;
        setLoadError(null);
      } else {
        unavailable(evalRes.success ? (scopeMatches ? invalidEvaluationRows : invalidEvaluationScope) : evalRes.error);
      }
    } catch {
      if (version === evaluationVersionRef.current) unavailable();
    } finally {
      if (pendingPlanAnalysisRef.current === version) {
        pendingPlanAnalysisRef.current = null;
        setRefreshingPlanAnalysis(false);
      }
    }
  }

  const handleToggleScheduleOffering = (offeringId: string) => {
    if (selectedOfferingIds.includes(offeringId)) {
      confirmToggleScheduleOffering(offeringId);
      return;
    }

    const newEval = evaluations.find((e) => e.offeringId === offeringId);
    if (!newEval) return;

    // Strict ineligibility blocking
    if (!newEval.canSelect || !newEval.isEligible || newEval.overallStatus !== 'AVAILABLE') {
      setConflictWarning({
        offeringId,
        courseName: newEval.courseName,
        messages: [
          `خطای عدم صلاحیت آموزشی: ${newEval.primaryReason || 'پیش‌نیازهای این درس رعایت نشده است.'}`,
          ...(newEval.missingPrerequisites && newEval.missingPrerequisites.length > 0
            ? [`پیش‌نیازهای پاس‌نشده: ${newEval.missingPrerequisites.map((p) => p.name).join('، ')}`]
            : []),
          ...(newEval.missingCorequisites && newEval.missingCorequisites.length > 0
            ? [`هم‌نیازهای انتخاب‌نشده: ${newEval.missingCorequisites.map((c) => c.name).join('، ')}`]
            : []),
        ],
      });
      return;
    }

    const currentSelected = evaluations.filter((e) => selectedOfferingIds.includes(e.offeringId));
    const messages: string[] = [];

    const candidate = { ...newEval, id: newEval.offeringId };
    currentSelected.forEach((existing) => {
      if (newEval.courseId === existing.courseId) return;
      const clashes = detectPlanConflicts([candidate, { ...existing, id: existing.offeringId }]);
      if (clashes.some(({ kind }) => kind === 'CLASS')) {
        messages.push(`تداخل زمان کلاس با درس "${existing.courseName}" (روز ${newEval.dayOfWeek} ساعت ${existing.startTime} تا ${existing.endTime})`);
      }
      if (clashes.some(({ kind }) => kind === 'EXAM')) {
        messages.push(`تداخل دقیق زمان امتحان با درس "${existing.courseName}" (${newEval.examDate})`);
      } else {
        const advisoryDay = unverifiedSameDayExam(newEval.examDate, existing.examDate);
        if (advisoryDay) messages.push(`همزمانی روز امتحان با درس "${existing.courseName}" (تاریخ ${advisoryDay}؛ ساعت‌ها را بررسی کنید)`);
      }
    });

    // Never invent 8/20/24-unit legal limits from a missing or stale profile.
    // The Express eligibility/selection response remains authoritative.
    const maxUnits = academicLimits?.effectiveMaxUnits;
    const isExtra = newEval.isExtraUnit;

    if (!isExtra && typeof maxUnits === 'number' && Number.isFinite(maxUnits)) {
      const currentUnits = currentSelected.reduce((sum, item) => {
        if (item.isExtraUnit) return sum;
        return sum + (item.units || 0);
      }, 0);

      if (currentUnits + (newEval.units || 0) > maxUnits) {
        messages.push(`افزودن این درس از سقف اعلام‌شده برای این دانشجو (${maxUnits} واحد) بیشتر می‌شود؛ نتیجه نهایی با سرور بررسی خواهد شد.`);
      }
    }

    if (messages.length > 0) {
      setConflictWarning({ offeringId, courseName: newEval.courseName, messages });
    } else {
      confirmToggleScheduleOffering(offeringId);
    }
  };

  const handleClearSchedule = () => {
    if (!planWritesBlocked) setClearConfirmOpen(true);
  };
  const confirmClearSchedule = async () => {
    // A full reset must clear priority/fallback state as well as selected IDs.
    if (await syncPlanToServer({ selectedOfferingIds:[], coursePriorities:[], offeringPriorities:{} })) {
      setSelectedOfferingIds([]);
      setCoursePriorities([]);
      setOfferingPriorities({});
      setClearConfirmOpen(false);
      // A confirmed reset keeps the chosen planner view open while
      // eligibility is recalculated from the now-empty saved selection.
      void refreshConfirmedPlanAnalysis([]);
    }
  };

  if (!user || !user.roles?.includes('student')) {
    return (
      <div className="p-8 text-center text-slate-500 text-xs">
        لطفاً ابتدا به عنوان دانشجو وارد سامانه شوید.
      </div>
    );
  }

  // The demo's empty defaults are not the user's saved or synthetic plan.
  // Mount the plan workspace once its first read settles instead of pushing
  // an already-visible navigation strip down when the guidance arrives.
  if (isBrowserDemo && !initialLoadComplete && !['demand', 'support', 'passed'].includes(activeTab)) {
    return (
      <div role="status" aria-live="polite" dir="rtl"
        className="dc-workspace-hero flex min-h-dvh min-w-0 flex-col gap-3 rounded-2xl border px-4 py-6 sm:px-6">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">در حال آماده‌سازی برنامهٔ دانشجو…</p>
        <div aria-hidden="true" className="darschin-loading-pulse h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const guidedDestination = stageDestination[journeyStep];
  const compactProductHeader = vahedchiProduct && (activeTab !== 'offerings' || journeyStep !== 0);
  const auxiliaryTask = vahedchiProduct && activeTab !== guidedDestination && !reviewingWeek;
  const currentJourneyTitle = STUDENT_JOURNEY_STEPS[Math.min(6, Math.max(0, journeyStep))].title;
  const journeyPanel = journeyReady ? (
        <StudentJourneyStepper step={journeyStep} busy={journeyBusy} blocked={planWritesBlocked} hasProfile={!!profile}
          hasCurriculum={!!curriculumId} academicLimits={academicLimits} profile={profile}
          wishlistCount={wishlistCourseIds.length}
          selectedGroupCount={readyPrimaryCount} reviewingWeek={reviewingWeek} onReviewWeek={reviewWeeklyPlan}
          displayedWorkspace={vahedchiLandingPreview&&isBrowserDemo?activeTab:undefined}
          displayedRegistrationStage={registrationStage} editingConfirmedCourses={editingConfirmedCourses}
          canReviewConfirmedWeek={activeTab === 'registration' && !editingConfirmedCourses && registrationStage === 'preferences' && readyPrimaryCount > 0}
          headingRef={journeyHeadingRef} onOpenProfile={() => setProfileModalOpen(true)}
          onStep={(step, restoreKeyboardFocus) => void updateJourney(step, restoreKeyboardFocus)} />
  ) : null;

  return (
    <div dir="rtl" className={"dc-student-workspace darschin-page space-y-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:space-y-6 md:pb-0"+(vahedchiProduct?" vh-student-workspace":"")}>
      {vahedchiProduct?<VahedchiProductStudentHeader name={user.name} demo={isBrowserDemo} ready={initialLoadComplete&&journeyReady} selected={selectedOfferingIds.length} conflicts={timeConflicts.length} limits={academicLimits??null} compact={compactProductHeader} onProfile={()=>setProfileModalOpen(true)} onImport={()=>setImportModalOpen(true)}/>:<>
      {/* Compact app home header: the desktop hero remains a separate layout. */}
      <section className="darschin-mobile-home dc-workspace-hero relative min-w-0 overflow-hidden rounded-2xl border px-3.5 py-3.5 md:hidden print:hidden" aria-label="ابزارهای سریع دانشجو">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-slate-950 dark:text-white">سلام، {user.name} 👋</h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">برنامهٔ این ترم، همیشه دم دستت</p>
          </div>
          <button type="button" onClick={() => selectMobileWorkspace('schedule')} aria-label="مشاهدهٔ برنامهٔ انتخابی"
            className="inline-flex min-h-11 shrink-0 flex-col items-center justify-center rounded-xl border border-teal-200 bg-white/90 px-3 text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-900 dark:bg-slate-800 dark:text-teal-200">
            <strong className="text-sm tabular-nums">{selectedOfferingIds.length.toLocaleString('fa-IR')}</strong>
            <span className="text-[10px] font-bold">گروه من</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setProfileModalOpen(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-full dc-secondary-action px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-teal-600">
            پروندهٔ تحصیلی
          </button>
          <button type="button" onClick={() => setImportModalOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full dc-primary-action px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-teal-400">
            <UploadCloud aria-hidden="true" className="h-4 w-4" /> دریافت دروس
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-amber-800 dark:text-amber-300">چارت‌های نمونهٔ دمو مصوبهٔ رسمی دانشگاه نیستند.</p>
      </section>

      {/* Header Panel */}
      <div className="dc-workspace-hero relative hidden min-w-0 overflow-hidden rounded-[1.35rem] md:block border p-3.5 sm:p-6 print:hidden">

        
        <div className="relative flex min-w-0 flex-col items-stretch justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <h2 className="mb-1.5 break-words text-[clamp(1.1rem,4vw,1.45rem)] font-bold leading-8 tracking-tight text-slate-950 dark:text-white">
              سلام، {user.name} 👋
            </h2>
            <div className="mb-2 inline-flex max-w-full items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/85 px-2.5 py-1 text-[11px] font-bold leading-5 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>چارت‌های نمونهٔ دمو مصوبهٔ رسمی دانشگاه نیستند.</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              از اینجا درس‌ها، برنامهٔ هفتگی و ترتیب ثبت را سریع مدیریت کن.
            </p>
            {academicLimits && (
              <details className="group mt-3 min-w-0 rounded-xl border border-teal-100 bg-white/65 dark:border-slate-700/70 dark:bg-slate-900/50">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-teal-900 dark:text-teal-200">جزئیات پیشرفت تحصیلی <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></summary>
                <div className="grid min-w-0 grid-cols-1 gap-2 border-t border-teal-100 p-3 sm:grid-cols-3 dark:border-slate-700/70">
                <div className="min-w-0 flex flex-col gap-1">
                  <span className="break-words text-[10px] leading-5 text-slate-500 dark:text-slate-400">رشته‌ای اجباری</span>
                  <span className="break-words text-[11px] font-bold leading-5 text-slate-700 dark:text-slate-300">
                    پاس‌شده: {academicLimits.majorRequiredPassed} | باقیمانده: {academicLimits.majorRequiredRemaining}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="break-words text-[10px] leading-5 text-slate-500 dark:text-slate-400">گرایشی اجباری</span>
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                    پاس‌شده: {academicLimits.trackRequiredPassed} | باقیمانده: {academicLimits.trackRequiredRemaining}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="break-words text-[10px] leading-5 text-slate-500 dark:text-slate-400">اختیاری (کل)</span>
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                    پاس‌شده: {academicLimits.electivesPassed}
                  </span>
                </div>
                </div>
              </details>
            )}
          </div>
          <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:w-auto lg:min-w-[20rem]">
            <button type="button" onClick={() => setProfileModalOpen(true)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-full dc-secondary-action px-3 py-2 text-center text-xs font-bold leading-5 focus-visible:ring-2 focus-visible:ring-teal-600">
              پروندهٔ تحصیلی
            </button>
            <button type="button" onClick={() => setImportModalOpen(true)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl dc-primary-action px-3 py-2 text-center text-xs font-extrabold leading-5 text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400">
              <UploadCloud aria-hidden="true" className="h-4 w-4 shrink-0" /> دریافت دروس
            </button>
            <p className="col-span-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">فایل دروس و راهنمای افزونه در پنجرهٔ «دریافت دروس» است.</p>
          </div>
        </div>
      </div>

      </>}
      {vahedchiLandingPreview&&!vahedchiProduct&&isBrowserDemo&&<VahedchiStudentCockpit ready={initialLoadComplete&&journeyReady} selected={selectedOfferingIds.length} conflicts={timeConflicts.length} unitLimit={academicLimits?.effectiveMaxUnits} active={activeTab} demandAccessible={Boolean(demandHistoryAccessible)} onSelect={selectMobileWorkspace}/>}

      {journeyPanel && (auxiliaryTask ? <details key={activeTab} className="vh-journey-disclosure" data-auxiliary-journey>
        <summary><span>راهنمای انتخاب واحد</span><strong>{currentJourneyTitle}</strong></summary>
        {journeyPanel}
      </details> : journeyPanel)}

      {/* Global Conflict Warning Banner */}
      {timeConflicts.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top-4 print:hidden">
          <div className="p-2 bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-400 rounded-xl shrink-0 mt-0.5">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
          </div>
          <div>
            <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 mb-1">
              هشدار تداخل زمانی در برنامه انتخابی
            </h3>
            <ul className="text-xs text-rose-700 dark:text-rose-300 space-y-1">
              {timeConflicts.map((conflict, idx) => (
                <li key={idx} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 dark:bg-rose-600"></span>
                  درس‌های <strong>{conflict.offering1}</strong> و <strong>{conflict.offering2}</strong>
                  {conflict.kind === 'EXAM' ? ' امتحان هم‌زمان در تاریخ ' : ' کلاس هم‌زمان در روز '}
                  <strong>{conflict.day}</strong> دارند.
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {prerequisiteConflicts.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top-4">
          <div className="p-2 bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-400 rounded-xl shrink-0 mt-0.5">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
          </div>
          <div>
            <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 mb-1">
              هشدار مغایرت پیش‌نیازها در برنامه انتخابی
            </h3>
            <ul className="text-xs text-rose-700 dark:text-rose-300 space-y-1">
              {prerequisiteConflicts.map((conflict, idx) => (
                <li key={idx} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 dark:bg-rose-600"></span>
                  درس <strong>{conflict.courseName}</strong> نیازمند پاس‌شدن: {conflict.missingPrerequisites.map(p => p.name).join('، ')}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Mobile-first student workspace navigation: no 4-tab overflow on phones. */}
      <nav aria-label="بخش‌های میز کار دانشجو" className={`dc-workspace-nav sticky top-[68px] z-30 hidden min-w-0 md:block rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 print:hidden ${isBrowserDemo ? 'md:top-0' : ''}`}>
        <div ref={tabStripRef} className="darschin-scroll-x flex flex-nowrap gap-1.5 pb-1" aria-label="جابجایی سریع بین بخش‌ها">
          {studentTabs.filter(tab => vahedchiProduct || (tab.id !== 'wishlist' && tab.id !== 'recommendations')).map(tab => {
            const TabIcon = tab.icon;
            const current = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                ref={element => { tabButtonsRef.current[tab.id] = element; }}
                disabled={tab.id === 'demand' && !demandHistoryAccessible && !current}
                title={tab.id === 'demand' && !demandHistoryAccessible ? 'پس از بازکردن فرم یا ثبت پاسخ، سوابق در دسترس خواهند بود' : undefined}
                onClick={() => navigateWorkspace(tab.id)}
                aria-current={current ? 'page' : undefined}
                data-tone={workspaceTone(tab.id)} className={`dc-workspace-tab flex min-h-11 shrink-0 items-center justify-start gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-right text-xs font-bold leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${current
                  ? 'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                  : 'border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'} disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <span data-tone={workspaceTone(tab.id)} className="dc-workspace-icon"><TabIcon aria-hidden={true} className="h-4 w-4 shrink-0" /></span>
                <span>{tab.short}</span>
                {tab.id === 'demand' && !demandSurveyAvailable && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">{demandHistoryAccessible?'سوابق':'بدون فرم فعال'}</span>}
              </button>
            );
          })}
        </div>
      </nav>

      <div aria-live="polite" className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/80 sm:px-4">
        {planStatus !== 'idle' && <span role="status" className="flex min-w-0 items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
          {planStatus === 'saving' ? <RefreshCw aria-hidden={true} className="h-4 w-4 animate-spin text-teal-700" />
            : planStatus === 'saved' ? <CheckCircle2 aria-hidden={true} className="h-4 w-4 text-emerald-600" />
            : planStatus === 'error' ? <AlertCircle aria-hidden={true} className="h-4 w-4 text-rose-600" />
            : <CheckCircle2 aria-hidden={true} className="h-4 w-4 text-slate-400" />}
          {planStatus === 'saving' ? 'در حال ذخیره تغییرات…'
            : planStatus === 'saved' ? 'تغییرات برنامه ثبت شد.'
            : planStatus === 'error' ? (loadError ? 'تأیید ذخیره ممکن نشد.' : 'برنامه ذخیره نشد.')
            : 'برای ثبت تغییرات از بخش برنامه‌ریز استفاده کنید.'}
        </span>}
        {refreshingPlanAnalysis && <span role="status">در حال به‌روزرسانی تحلیل برنامه…</span>}
        <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">{selectedOfferingIds.length} گروه در برنامهٔ من</span>
      </div>

      {(planError || loadError) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
          <AlertCircle aria-hidden={true} className="h-5 w-5 shrink-0" />
          <span className="flex-1">{planError || loadError}</span>
          {loadError && (
            <button type="button" disabled={planStatus === 'saving' || refreshingPlanAnalysis} onClick={() => {
              const selections = retryPlanAnalysisRef.current;
              void (selections === null ? fetchDashboardData() : refreshConfirmedPlanAnalysis(selections));
            }}
              className="min-h-11 rounded-lg border border-rose-300 px-3 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-700">
              دریافت دوباره اطلاعات
            </button>
          )}
        </div>
      )}

      {receiptNotice && !loading && !loadError && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
          <AlertCircle aria-hidden={true} className="h-5 w-5 shrink-0" />
          <span>{receiptNotice}</span>
        </div>
      )}

      {/* Tab Content */}
      <section ref={workspaceRef} tabIndex={-1} className="min-h-[240px] min-w-0 scroll-mt-6 focus:outline-none sm:min-h-[400px] md:scroll-mt-36" aria-label={studentTabs.find(tab => tab.id === activeTab)?.label}>
        {vahedchiProduct&&<header className="vh-section-title" data-student-section={activeTab}><h2>{studentTabs.find(tab=>tab.id===activeTab)?.label}</h2></header>}
        {vahedchiLandingPreview&&!vahedchiProduct&&isBrowserDemo&&<VahedchiStudentSectionBar active={activeTab} label={studentTabs.find(tab=>tab.id===activeTab)?.label??'میز کار دانشجو'} onReturn={()=>{const target=document.getElementById('vc-student-cockpit');target?.scrollIntoView({block:'start',behavior:'instant'});target?.focus({preventScroll:true});}}/>}
        <div className="mb-4"><ContextualHelp key={activeTab} audience="student" content={studentSectionHelp[activeTab]} /></div>
        {journeyReady && activeTab === 'offerings' && (journeyStep === 0 || journeyStep === 2) ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center dark:border-emerald-950 dark:bg-emerald-950/30">
            <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-100">
              {journeyStep === 0 ? 'از پروندهٔ خودت شروع کن' : 'شرایط انتخاب واحدت را بررسی کن'}
            </h3>
            <p className="mt-2 text-sm leading-8 text-emerald-950 dark:text-emerald-200">
              {journeyStep === 0
                ? 'بعد از بررسی مشخصات، درس‌هایی که واقعاً پاس کرده‌ای را ثبت می‌کنی. جدول گروه‌ها و انتخاب نهایی در مراحل بعد می‌آیند.'
                : 'سقف واحد و شرایط این نیمسال در راهنمای بالا نمایش داده شده‌اند. پس از تأیید، درس‌های مجاز و پیشنهادها را در همان صفحه انتخاب درس می‌بینی.'}
            </p>
            <button type="button" onClick={() => setProfileModalOpen(true)}
              className="mt-3 min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white focus-visible:ring-2 focus-visible:ring-emerald-300">
              بررسی یا اصلاح پرونده
            </button>
          </div>
        ) : loading && activeTab !== 'demand' && activeTab !== 'support' && activeTab !== 'passed' ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-teal-600 rounded-full animate-spin" />
            <span className="text-xs font-medium">در حال بارگذاری و تحلیل داده‌ها...</span>
          </div>
        ) : (
          <>
            {activeTab === 'offerings' && (
              <OfferingsList
                evaluations={evaluations}
                selectedOfferingIds={selectedOfferingIds}
                onToggleScheduleOffering={handleToggleScheduleOffering}
                onOpenProfileModal={() => setProfileModalOpen(true)}
                wishlistCourseIds={wishlistCourseIds}
                initiallyShowWishlist={journeyStep === 5}
                onOpenWishlist={openRegistrationCourses}
              />
            )}
            
            {activeTab === 'wishlist' && (
              <StudentWishlistBuilder key={studentCatalogContextKey(profile,curriculumId)} curriculumId={curriculumId} wishlistCourseIds={wishlistCourseIds}
                evaluations={evaluations} recommendations={recommendations} onSave={saveWishlist} locked={planWritesBlocked} analysisRefreshing={refreshingPlanAnalysis} />
            )}

            {activeTab === 'recommendations' && (
              <RecommendationsPanel
                recommendations={recommendations}
                evaluations={evaluations}
                selectedOfferingIds={selectedOfferingIds}
                onToggleScheduleOffering={handleToggleScheduleOffering}
                demandCourseIds={demandCourseIds}
                demandSurveyAvailable={demandSurveyAvailable}
                onOpenDemand={() => navigateWorkspace('demand')}
              />
            )}

            {activeTab === 'schedule' && (
              <SchedulePlanner
                evaluations={evaluations}
                selectedOfferingIds={selectedOfferingIds}
                coursePriorities={coursePriorities}
                offeringPriorities={offeringPriorities}
                onToggleScheduleOffering={handleToggleScheduleOffering}
                onSelectPrimaryOffering={handleSelectPrimaryOffering}
                onAddFallbackOffering={handleAddFallbackOffering}
                onRemoveFallbackOffering={handleRemoveFallbackOffering}
                onReorderCourses={handleReorderCourses}
                onClearSchedule={handleClearSchedule}
                onOpenOfferings={() => navigateWorkspace('offerings')}
                productName={vahedchiProduct ? 'واحدچی' : 'درس‌چین'}
                planBusy={planWritesBlocked}
                analysisRefreshing={refreshingPlanAnalysis}
                isDemo={isBrowserDemo}
                hidePriorityTab={true}
                plannerView={plannerView}
                onPlannerViewChange={setPlannerView}
                profile={profile}
                currentTerm={currentTerm}
                academicLimits={academicLimits}
              />
            )}

            {reviewingWeek && (
              <section aria-label="جدول هفتگی گروه‌های ذخیره‌شده" className="space-y-4">
                <p className="rounded-xl bg-slate-50 p-3 text-sm leading-7 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  جدول همهٔ گروه‌های ذخیره‌شده را برای مرور نشان می‌دهد؛ گروه‌های جایگزینِ صرفاً اولویت‌دار در این نما نمی‌آیند. این مرور چیزی در برنامه یا سامانهٔ معیار ثبت نمی‌کند.
                </p>
                {ambiguousSelectedCourses.length>0&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-sm leading-7 text-amber-950 dark:bg-amber-950 dark:text-amber-100">برای {ambiguousSelectedCourses.map(id=>evaluations.find(row=>row.courseId===id)?.courseName||id).join('، ')} بیش از یک گروه ذخیره شده است؛ همه فقط برای مرور نمایش داده می‌شوند. پیش از اتکا به برنامه، در مرحلهٔ استاد گروه اول را مشخص کن.</p>}
                {selectedItems.some(item => !wishlistCourseIds.includes(item.courseId)) && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  جدول گروه‌های باقی‌مانده از برنامهٔ قبلی را هم نشان می‌دهد. گروه‌هایی که در فهرست درس‌های منتخب نیستند وارد صف ثبت نمی‌شوند.
                </p>}
                {selectedItems.length < new Set(selectedOfferingIds).size && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  اطلاعات بعضی گروه‌های ذخیره‌شده در دسترس نیست؛ این جدول همهٔ برنامه را نشان نمی‌دهد.
                </p>}
                {selectedItems.length === 0 ? <p>هنوز گروه ذخیره‌شده‌ای برای نمایش در جدول در دسترس نیست.</p> :
                  <>
                    <details className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <summary className="min-h-11 cursor-pointer rounded-xl px-3 py-3 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
                        مرور امتحان‌ها
                      </summary>
                      <ExamCalendar selectedItems={selectedItems} />
                    </details>
                    <FluidWeekTimetable entries={selectedItems.map(item => ({
                      id: item.offeringId, title: item.courseName, day: item.dayOfWeek,
                      start: item.startTime, end: item.endTime,
                      subtitle: `گروه ${item.groupCode || 'نامشخص'} · ${item.instructor || 'استاد نامشخص'}`,
                      conflict: classConflictOfferings.has(item.offeringId),
                    }))} />
                  </>}
              </section>
            )}

            {activeTab === 'registration' && !reviewingWeek && (
              <CourseRegistrationFlow
                stage={editingConfirmedCourses ? 'courses' : registrationStage} onStage={(stage, restoreKeyboardFocus = false) => {
                  if (stage === 'courses') {
                    openRegistrationCourses();
                    return;
                  }
                  // Going from the course picker to teachers changes the saved step
                  // both on the first pass and when revising a completed queue.
                  if (journeyReady && (journeyStep === 4 || journeyStep === 6 || editingConfirmedCourses)) {
                    if (wishlistCourseIds.length) void updateJourney(5, restoreKeyboardFocus);
                    return;
                  }
                  setRegistrationStage(stage);
                }}
                curriculumId={curriculumId} profile={profile} evaluations={evaluations}
                recommendations={recommendations} wishlistCourseIds={wishlistCourseIds}
                selectedOfferingIds={selectedOfferingIds} coursePriorities={coursePriorities}
                offeringPriorities={offeringPriorities} onSaveWishlist={saveWishlist}
                onPrimary={handleSelectPrimaryOffering} onAddFallback={handleAddFallbackOffering}
                onRemoveFallback={handleRemoveFallbackOffering}
                onReorderAlternatives={handleReorderAlternatives}
                onReorderCourses={handleReorderCourses}
                onPreviewSuggestedSchedule={previewSuggestedSchedule}
                onApplySuggestedSchedule={handleApplySuggestedSchedule}
                academicMaxUnits={academicLimits?.effectiveMaxUnits}
                planBusy={planWritesBlocked}
                planSaving={planSaving}
                analysisRefreshing={refreshingPlanAnalysis} onRefreshAnalysis={retryRegistrationCoverage}
                showStandaloneStages={!journeyReady || journeyStep < 4}
                preferenceView={!journeyReady || journeyStep < 5 ? 'combined' : journeyStep === 5 ? 'teachers' : 'queue'}
              />
            )}

            {activeTab === 'demand' && <DemandWorkspace role="student" />}
            {activeTab === 'passed' && (
              <PassedCoursesManager key={user?.id} onPassedCoursesChanged={fetchDashboardData} />
            )}
            {activeTab === 'support' && <StudentHelpCenter />}
          </>
        )}
      </section>

      <StudentMobileDock active={activeTab} demandAvailable={demandHistoryAccessible} onSelect={selectMobileWorkspace} />

      {isProfileModalOpen&&<AcademicProfileModal
        key={user.id}
        onClose={() => setProfileModalOpen(false)}
        onProfileUpdated={fetchDashboardData}
      />}

            <ImportOfferingsModal
        isOpen={isImportModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={fetchDashboardData}
        academicScope={profile}
      />

      {/* Destructive plan reset: keep focus and scroll inside this in-app dialog. */}
      {clearConfirmOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
          <div ref={clearDialogRef} dir="rtl" role="alertdialog" aria-modal="true"
            aria-labelledby="student-clear-title" aria-describedby="student-clear-desc"
            className="darschin-dialog darschin-page my-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[1.5rem] border border-rose-200 bg-white p-4 shadow-2xl dark:border-rose-900 dark:bg-slate-900 sm:p-6">
            <h3 id="student-clear-title" className="mb-3 text-lg font-black text-slate-950 dark:text-white">پاک‌کردن برنامهٔ انتخابی؟</h3>
            <p id="student-clear-desc" className="mb-5 text-sm leading-7 text-slate-600 dark:text-slate-300">
              {selectedOfferingIds.length} گروه انتخاب‌شده، ترتیب درس‌ها و گروه‌های جایگزین از برنامه پاک می‌شوند. پاک‌سازی فقط پس از تأیید سرور اعمال می‌شود.
            </p>
            {planStatus === 'error' && planError && (
              <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-6 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{planError}</p>
            )}
            {loadError && (
              <button type="button" className="mb-3 min-h-11 w-full rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-900 focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-100"
                onClick={() => { setClearConfirmOpen(false); void fetchDashboardData(); }}>
                دریافت دوباره اطلاعات
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button ref={clearCancelRef} type="button" disabled={planStatus === 'saving'}
                onClick={() => setClearConfirmOpen(false)}
                className="min-h-11 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
                انصراف
              </button>
              <button type="button" disabled={planWritesBlocked}
                onClick={() => void confirmClearSchedule()}
                className="min-h-11 rounded-xl bg-rose-700 px-3 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-50">
                {planStatus === 'saving' ? 'در حال پاک‌سازی…' : 'بله، پاک کن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conflict Warning Modal */}
      {conflictWarning && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
          <div ref={conflictDialogRef} dir="rtl" role="alertdialog" aria-modal="true" aria-labelledby="student-conflict-dialog-title" aria-describedby="student-conflict-dialog-desc" className="darschin-dialog darschin-page my-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[1.75rem] border border-amber-200 bg-white p-4 shadow-2xl dark:border-amber-800/40 dark:bg-slate-900 sm:p-6">
            <div className="flex items-center gap-3 mb-4 text-amber-600 dark:text-amber-500">
              <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
              <h3 id="student-conflict-dialog-title" className="text-lg font-black sm:text-xl">هشدار تداخل برنامه</h3>
            </div>
            
            <p id="student-conflict-dialog-desc" className="mb-4 break-words text-sm leading-7 text-slate-700 dark:text-slate-300">
              درخواست افزودن درس <strong>{conflictWarning.courseName}</strong> نیازمند بررسی موارد زیر است. تأیید شما قوانین سرور را دور نمی‌زند:
            </p>
            
            <ul className="mb-5 space-y-2">
              {conflictWarning.messages.map((msg, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-400 p-3 rounded-xl border border-amber-200 dark:border-amber-800/50">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span className="min-w-0 break-words leading-relaxed">{msg}</span>
                </li>
              ))}
            </ul>
            
            {planStatus === 'error' && planError && (
              <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-6 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{planError}</p>
            )}
            {loadError && (
              <button type="button" className="mb-3 min-h-11 w-full rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-900 focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-100"
                onClick={() => { setConflictWarning(null); void fetchDashboardData(); }}>
                دریافت دوباره اطلاعات
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" ref={conflictCancelRef} disabled={planStatus === 'saving'}
                onClick={() => setConflictWarning(null)}
                className="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                انصراف
              </button>
              <button type="button" disabled={planWritesBlocked}
                onClick={() => void confirmToggleScheduleOffering(conflictWarning.offeringId)}
                className="min-h-11 min-w-0 rounded-xl bg-amber-600 px-3 py-2 text-xs font-extrabold leading-6 text-white shadow-lg shadow-amber-500/20 transition-colors hover:bg-amber-700 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 sm:text-sm"
              >
                درخواست ثبت با بررسی سرور
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
