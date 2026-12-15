// ============================================================================
// DARSCHYN (درس‌چین) - Course Offerings, Section Selection & Priority Planning
// ============================================================================

import React, { useState, useMemo, useRef, useLayoutEffect } from 'react';
import { catalogSearchKey } from '../utils/catalog-search';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  User,
  Calendar,
  Layers,
  Search,
  Plus,
  Minus,
  Info,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ArrowUp,
  ArrowDown,
  Copy,
  SlidersHorizontal,
  Bookmark,
} from 'lucide-react';
import { CourseCategory, EligibilityStatus, CourseEligibilityResult } from '../types';
import { basketOfferingCoverage, orderedBasketOfferings } from '../domain/student-offering-basket';
import { copyTextWithFallback } from '../utils/clipboard';

function offeringCopyCode(section: Pick<CourseEligibilityResult, 'rawCourseCode' | 'groupCode'>): string | null {
  const course = section.rawCourseCode?.trim();
  const group = section.groupCode?.trim();
  if (!course || course === '---' || /^DEMO[-_]/i.test(course) || !group || group === '---') return null;
  return course + '_' + group;
}

interface OfferingsListProps {
  evaluations: CourseEligibilityResult[];
  selectedOfferingIds: string[];
  onToggleScheduleOffering: (offeringId: string) => void;
  onOpenProfileModal: () => void;
  /** Course IDs, never offering IDs. This is a nonbinding preference basket. */
  wishlistCourseIds?: string[];
  initiallyShowWishlist?: boolean;
  onOpenWishlist?: () => void;
  coursePriorities?: Record<string, number>;
  onUpdateCoursePriority?: (courseId: string, direction: 'up' | 'down') => void;
  offeringPriorities?: Record<string, string[]>; // courseId -> array of offeringIds in priority order
  onUpdateOfferingPriority?: (courseId: string, offeringId: string, direction: 'up' | 'down') => void;
}

export const OfferingsList: React.FC<OfferingsListProps> = ({
  evaluations,
  selectedOfferingIds,
  onToggleScheduleOffering,
  onOpenProfileModal,
  wishlistCourseIds = [],
  initiallyShowWishlist = false,
  onOpenWishlist,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'BLOCKED' | 'ALREADY_PASSED' | 'NEEDS_REVIEW'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [expandedCourseIds, setExpandedCourseIds] = useState<Record<string, boolean>>({});
  const copyRequest = useRef(0);
  const [copyNotice, setCopyNotice] = useState<{
    codes: string; offeringId: string | null; copied: boolean;
  } | null>(null);
  const [basketOnly, setBasketOnly] = useState(initiallyShowWishlist && wishlistCourseIds.length > 0);

  // Group evaluations by course
  const groupedCourses = useMemo(() => {
    const map = new Map<string, {
      courseId: string;
      courseCode: string;
      courseName: string;
      units: number;
      category: string;
      classification?: string;
      overallStatus: EligibilityStatus;
      canSelect: boolean;
      primaryReason?: string;
      missingPrerequisites?: { code: string; name: string }[];
      missingCorequisites?: { code: string; name: string }[];
      sections: CourseEligibilityResult[];
    }>();

    evaluations.forEach((item) => {
      const cId = item.courseId || item.courseCode || item.courseName;
      if (!map.has(cId)) {
        map.set(cId, {
          courseId: cId,
          courseCode: item.courseCode,
          courseName: item.courseName,
          units: item.units,
          category: item.category,
          classification: item.curriculumContext?.classification,
          overallStatus: item.overallStatus,
          canSelect: item.canSelect,
          primaryReason: item.primaryReason,
          missingPrerequisites: item.missingPrerequisites,
          missingCorequisites: item.missingCorequisites,
          sections: [],
        });
      }
      map.get(cId)!.sections.push(item);
    });

    return Array.from(map.values());
  }, [evaluations]);

  const basketCoverage = useMemo(() => basketOfferingCoverage(wishlistCourseIds, groupedCourses.map(g => g.courseId)),
    [wishlistCourseIds, groupedCourses]);
  const relevantGroups = useMemo(() => orderedBasketOfferings(groupedCourses, wishlistCourseIds, basketOnly),
    [groupedCourses, wishlistCourseIds, basketOnly]);

  const searchKeys = useMemo(() => new Map(relevantGroups.map(group => [group.courseId, [
    group.courseName,
    group.courseCode,
    ...group.sections.flatMap(section => {
      const groupCode = section.groupCode?.trim();
      const courseCode = group.courseCode?.trim();
      const listedPair = courseCode && courseCode !== '---' && groupCode && groupCode !== '---'
        ? courseCode + '_' + groupCode : '';
      return [section.instructor || '', listedPair, offeringCopyCode(section) || ''];
    }),
  ].filter(Boolean).map(catalogSearchKey)])), [relevantGroups]);
  const normalizedQuery = catalogSearchKey(searchQuery);

  // The same classification drives counts and filtering; it never changes
  // a section's authoritative eligibility.
  const { statusByCourse, statusCounts } = useMemo(() => {
    const statusByCourse = new Map<string, Exclude<typeof statusFilter, 'ALL'>>();
    const statusCounts = { AVAILABLE: 0, BLOCKED: 0, ALREADY_PASSED: 0, NEEDS_REVIEW: 0 };
    for (const group of relevantGroups) {
      const status = group.overallStatus;
      const bucket = status === 'AVAILABLE' && group.sections.some(section => section.canSelect)
        ? 'AVAILABLE'
        : status === 'BLOCKED_PREREQUISITE' || status === 'BLOCKED_COREQUISITE' ? 'BLOCKED'
        : status === 'ALREADY_PASSED' ? 'ALREADY_PASSED'
        : 'NEEDS_REVIEW';
      statusByCourse.set(group.courseId, bucket);
      statusCounts[bucket] += 1;
    }
    return { statusByCourse, statusCounts };
  }, [relevantGroups]);

  const filteredGroups = useMemo(() => {
    return relevantGroups.filter(group =>
      (!normalizedQuery || searchKeys.get(group.courseId)?.some(key => key.includes(normalizedQuery))) &&
      (statusFilter === 'ALL' || statusByCourse.get(group.courseId) === statusFilter) &&
      (categoryFilter === 'ALL' || group.category === categoryFilter));
  }, [relevantGroups, searchKeys, normalizedQuery, statusByCourse, statusFilter, categoryFilter]);

  const filtersActive = Boolean(normalizedQuery) || statusFilter !== 'ALL' || categoryFilter !== 'ALL';
  const resetFilters = () => {
    searchInput.current?.focus();
    setSearchQuery('');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
  };
  const toggleCourseExpand = (cId: string) => {
    setExpandedCourseIds((prev) => ({ ...prev, [cId]: !(prev[cId] ?? true) }));
  };

  const getStatusBadge = (status: EligibilityStatus) => {
    switch (status) {
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5" />
            قابل اخذ
          </span>
        );
      case 'BLOCKED_PREREQUISITE':
      case 'BLOCKED_COREQUISITE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <XCircle className="w-3.5 h-3.5" />
            غیرقابل اخذ (عدم رعایت {status === 'BLOCKED_COREQUISITE' ? 'هم‌نیاز' : 'پیش‌نیاز'})
          </span>
        );
      case 'ALREADY_PASSED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80">
            <ShieldCheck className="w-3.5 h-3.5" />
            قبلاً پاس‌شده
          </span>
        );
      case 'NEEDS_REVIEW':
      case 'NOT_IN_CURRICULUM':
      case 'MAJOR_MISMATCH':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <AlertCircle className="w-3.5 h-3.5" />
            نیازمند بررسی
          </span>
        );
    }
  };

  const selectedIds = new Set(selectedOfferingIds);
  const selectedById = new Map<string, string | null>();
  for (const offering of evaluations) {
    if (!selectedIds.has(offering.offeringId)) continue;
    // A duplicated result cannot prove which code belongs to the saved group.
    selectedById.set(offering.offeringId, selectedById.has(offering.offeringId) ? null : offeringCopyCode(offering));
  }
  const selectedCodes = selectedOfferingIds.map(id => selectedById.get(id));
  const canCopySelected = selectedCodes.length > 0 &&
    selectedIds.size === selectedOfferingIds.length && selectedCodes.every(Boolean);
  const bulkCode = canCopySelected ? selectedCodes.join('\n') : '';
  useLayoutEffect(() => () => {
    // An old request may no longer represent this eligibility report or selection.
    copyRequest.current++;
  }, [evaluations, bulkCode]);
  const activeNotice = copyNotice && (copyNotice.offeringId === null
    ? copyNotice.codes === bulkCode
    : evaluations.some(item => item.offeringId === copyNotice.offeringId &&
      offeringCopyCode(item) === copyNotice.codes)) ? copyNotice : null;
  async function copyOfferingCodes(codes: string, offeringId: string | null) {
    const currentRequest = ++copyRequest.current;
    setCopyNotice(null);
    const isCurrent = () => currentRequest === copyRequest.current;
    const copied = await copyTextWithFallback(codes, isCurrent);
    if (isCurrent()) setCopyNotice({codes, offeringId, copied});
  }

  return (
    <div className="space-y-4 vh-offerings" data-student-offerings>
      {wishlistCourseIds.length > 0 && (
        <section aria-label="انتقال سبد علاقه‌مندی به انتخاب گروه" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-950 dark:bg-emerald-950/30">
          <p className="font-bold text-emerald-950 dark:text-emerald-100">از سبد علاقه‌مندی تا انتخاب گروه واقعی</p>
          <p className="mt-1 text-xs leading-7 text-emerald-950 dark:text-emerald-200">
            {basketCoverage.offered.toLocaleString('fa-IR')} درس از {wishlistCourseIds.length.toLocaleString('fa-IR')} علاقه‌مندی، گروه ارائه‌شده دارد.
            {basketCoverage.missing.length > 0 && ' ' + basketCoverage.missing.length.toLocaleString('fa-IR') + ' درس هنوز گروهی در داده‌های فعلی ندارد.'}
            {' '}وجود گروه به‌معنی مجازبودن ثبت نیست؛ پیش‌نیاز، سقف و تداخل جدا بررسی می‌شوند.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={basketOnly} onClick={() => setBasketOnly(!basketOnly)}
              className="min-h-11 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white focus-visible:ring-2 focus-visible:ring-emerald-300">
              {basketOnly ? 'نمایش همهٔ درس‌ها' : 'فقط درس‌های سبد من'}
            </button>
            {onOpenWishlist && <button type="button" onClick={onOpenWishlist}
              className="min-h-11 rounded-xl border border-emerald-300 px-3 text-xs font-bold text-emerald-950 dark:text-emerald-100">ویرایش سبد علاقه‌مندی</button>}
          </div>
        </section>
      )}
      {/* Search & Filter Controls */}
      <div className="vh-offerings-tools min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-4">
        <div className="flex min-w-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Search Box */}
          <label className="vh-records-field flex-1">
            <span>جست‌وجوی درس و استاد</span>
            <input
              id="inputSearchOfferings"
              ref={searchInput}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="عنوان درس، نام استاد یا کد درس و گروه…"
              className="darschin-field w-full min-h-11 px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 focus:ring-2 focus:ring-teal-600 text-slate-900 dark:text-white"
            />
          </label>

          {/* Group code copy and category filter */}
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <label className="vh-records-field flex-1">
              <span>نوع درس</span>
            <select
              id="selectOfferingsCategoryFilter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-white font-medium"
            >
              <option value="ALL">همه دسته‌بندی‌ها</option>
              <option value="پایه">دروس پایه</option>
              <option value="اصلی">دروس اصلی</option>
              <option value="تخصصی">دروس تخصصی</option>
              <option value="عمومی">دروس عمومی</option>
              <option value="اختیاری">دروس اختیاری</option>
              <option value="آزمایشگاه">آزمایشگاه و کارگاه</option>
              <option value="پروژه">پروژه</option>
              <option value="کارآموزی">کارآموزی</option>
              <option value="سایر">سایر</option>
            </select>
            </label>

            {selectedOfferingIds.length > 0 && (
              <button
                type="button"
                disabled={!canCopySelected}
                aria-label="کپی کد گروه‌های انتخاب‌شده"
                onClick={() => { if (bulkCode) void copyOfferingCodes(bulkCode, null); }}
                className="flex min-h-11 items-center gap-1.5 px-3 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-xl shadow-xs transition-all shrink-0 disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کپی کد گروه‌ها ({selectedOfferingIds.length})</span>
              </button>
            )}
          </div>
          {selectedOfferingIds.length > 0 && !canCopySelected && (
            <p className="text-xs text-slate-600 dark:text-slate-300">کد بعضی گروه‌های انتخاب‌شده موجود نیست یا چند نتیجه برای یک گروه وجود دارد. گروه‌ها را دوباره بررسی کن.</p>
          )}
          <p role="status" className="text-xs text-slate-600 dark:text-slate-300">
            {activeNotice && (activeNotice.copied
              ? 'کد گروه‌ها کپی شد؛ ثبت نهایی را در سامانهٔ رسمی دانشگاه بررسی کن.'
              : 'کپی خودکار ممکن نیست؛ کد زیر را دستی کپی کن.')}
          </p>
          {activeNotice && !activeNotice.copied && (
            <textarea
              aria-label="کد برای کپی دستی"
              dir="ltr"
              readOnly
              rows={Math.min(5, activeNotice.codes.split('\n').length)}
              value={activeNotice.codes}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          )}
        </div>

        {/* Status Filter Pills */}
        <div className="vh-offerings-status flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800" role="group" aria-label="فیلتر وضعیت اخذ">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-2">
            فیلتر وضعیت اخذ:
          </span>
          <button
            type="button"
            aria-pressed={statusFilter === 'ALL'}
            onClick={() => setStatusFilter('ALL')}
            className={`min-h-11 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              statusFilter === 'ALL'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            همه دروس ({relevantGroups.length})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'AVAILABLE'}
            onClick={() => setStatusFilter('AVAILABLE')}
            className={`min-h-11 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              statusFilter === 'AVAILABLE'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
            }`}
          >
            قابل اخذ ({statusCounts.AVAILABLE})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'BLOCKED'}
            onClick={() => setStatusFilter('BLOCKED')}
            className={`min-h-11 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              statusFilter === 'BLOCKED'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
            }`}
          >
            دارای پیش‌نیاز یا هم‌نیاز ({statusCounts.BLOCKED})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'ALREADY_PASSED'}
            onClick={() => setStatusFilter('ALREADY_PASSED')}
            className={`min-h-11 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              statusFilter === 'ALREADY_PASSED'
                ? 'bg-slate-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            قبلاً پاس‌شده ({statusCounts.ALREADY_PASSED})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === 'NEEDS_REVIEW'}
            onClick={() => setStatusFilter('NEEDS_REVIEW')}
            className={`min-h-11 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              statusFilter === 'NEEDS_REVIEW'
                ? 'bg-amber-800 text-white shadow-xs'
                : 'bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            نیازمند بررسی ({statusCounts.NEEDS_REVIEW})
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" data-offerings-count className="text-sm text-slate-600 dark:text-slate-300">{filteredGroups.length.toLocaleString('fa-IR')} درس از {relevantGroups.length.toLocaleString('fa-IR')} مورد</p>
          {filtersActive && <button type="button" onClick={resetFilters} className="vh-records-clear min-h-11 rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700">پاک کردن فیلترهای ارائه</button>}
        </div>
      </div>

      {/* Grouped Courses List */}
      <div className="space-y-3">
        {filteredGroups.length === 0 ? (
          <div className="p-12 text-center bg-liquid-glass rounded-3xl">
            <p className="text-xs text-slate-500">هیچ درسی با شرایط جستجو و فیلتر انتخاب‌شده یافت نشد.</p>
          </div>
        ) : (
          filteredGroups.map((grp, cIdx) => {
            const selectedSectionInCourse = grp.sections.find((s) => selectedOfferingIds.includes(s.offeringId));
            const isAnySelected = Boolean(selectedSectionInCourse);
            const isExpanded = expandedCourseIds[grp.courseId] ?? true; // Default expanded

            return (
              <article
                key={grp.courseId}
                data-offering-course data-course-selected={isAnySelected}
                className={`vh-offering-course bg-liquid-glass rounded-3xl transition-all overflow-hidden border ${
                  isAnySelected
                    ? 'border-teal-600/80 shadow-md ring-1 ring-teal-600/20'
                    : 'border-white/50 dark:border-slate-800/80 shadow-xs'
                }`}
              >
                {/* Course Header */}
                <div className="vh-offering-heading p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/30 dark:bg-slate-800/30 border-b border-slate-200/50 dark:border-slate-700/50">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 flex items-center justify-center font-mono font-bold text-xs shrink-0">
                      {cIdx + 1}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          {grp.courseName}
                        </h4>
                        <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          کد: <bdi dir="ltr">{grp.courseCode}</bdi>
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold">
                          {grp.units} واحد ({grp.category})
                        </span>
                        {grp.classification && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-medium">
                            {grp.classification === 'MAJOR_REQUIRED' && 'رشته‌ای اجباری'}
                            {grp.classification === 'MAJOR_ELECTIVE' && 'رشته‌ای اختیاری'}
                            {grp.classification === 'TRACK_REQUIRED' && 'گرایشی اجباری'}
                            {grp.classification === 'TRACK_ELECTIVE' && 'گرایشی اختیاری'}
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-medium">
                          {grp.sections.length} گروه ارائه‌شده
                        </span>
                      </div>

                      {/* Missing Prereqs Warning */}
                      {grp.missingPrerequisites && grp.missingPrerequisites.length > 0 && (
                        <div className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>پیش‌نیاز گذرانده‌نشده: {grp.missingPrerequisites.map((p) => p.name).join('، ')}</span>
                        </div>
                      )}

                      {/* Missing Coreqs Warning */}
                      {grp.missingCorequisites && grp.missingCorequisites.length > 0 && (
                        <div className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>هم‌نیاز انتخاب‌نشده: {grp.missingCorequisites.map((p) => p.name).join('، ')} (باید این درس یا هم‌نیاز آن همزمان انتخاب شوند)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    {getStatusBadge(statusByCourse.get(grp.courseId) === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : grp.overallStatus)}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={'گروه‌های ' + grp.courseName}
                      onClick={() => toggleCourseExpand(grp.courseId)}
                      className="vh-offering-expand inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      title={isExpanded ? 'بستن گروه‌ها' : 'مشاهده گروه‌ها'}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Offerings / Sections List under this course */}
                {isExpanded && (
                  <div className="vh-offering-groups p-3 sm:p-4 space-y-2 bg-slate-50/50 dark:bg-slate-900/30">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block px-1 mb-1">
                      انتخاب گروه و استاد مورد نظر (بدون تحمیل گروه خاص):
                    </span>

                    <div className="grid grid-cols-1 gap-2">
                      {grp.sections.map((section, sIdx) => {
                        const isSelected = selectedOfferingIds.includes(section.offeringId);
                        const isSelectable = section.canSelect;
                        const clipboardCode = offeringCopyCode(section);

                        return (
                          <div
                            key={section.offeringId}
                            data-offering-group data-group-selected={isSelected}
                            className={`vh-offering-group p-3 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isSelected
                                ? 'bg-teal-50/90 dark:bg-teal-950/60 border-teal-600 shadow-xs'
                                : !isSelectable
                                ? 'bg-slate-50/80 dark:bg-slate-900/40 border-slate-200/50 dark:border-slate-800/50 opacity-80'
                                : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                                  isSelected
                                    ? 'bg-teal-700 text-white shadow-xs'
                                    : !isSelectable
                                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                                    : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <bdi dir="auto">{section.groupCode || '—'}</bdi>
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={!clipboardCode}
                                    aria-label={`کپی کد ${section.courseName}، گروه ${section.groupCode}`}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      if (clipboardCode) void copyOfferingCodes(clipboardCode, section.offeringId);
                                    }}
                                    className="inline-flex min-h-11 min-w-11 items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md text-slate-600 dark:text-slate-300 hover:text-teal-700 transition-colors disabled:opacity-50"
                                    title={clipboardCode ? 'کپی کد درس' : 'کد ارائه در دسترس نیست'}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="font-bold text-xs text-slate-900 dark:text-white">
                                    گروه <bdi dir="auto">{section.groupCode || 'نامشخص'}</bdi> — استاد {section.instructor || 'نامشخص'}
                                  </span>
                                  {isSelected && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                                      در برنامهٔ انتخاب‌شده
                                    </span>
                                  )}
                                  {!isSelectable && !isSelected && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                      غیرقابل اخذ
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    {section.dayOfWeek || 'زمان نامشخص'} (<bdi dir="ltr">{section.startTime || '--'}</bdi> تا <bdi dir="ltr">{section.endTime || '--'}</bdi>)
                                  </span>
                                  {section.examDate && (
                                    <span className="flex items-center gap-1 text-slate-500">
                                      <Calendar className="w-3 h-3 text-slate-400" />
                                      امتحان: {section.examDate}
                                    </span>
                                  )}
                                  {section.capacity !== undefined && (
                                    <span className="text-slate-500 font-mono">
                                      {section.enrolledCountKnown === false
                                        ? 'ظرفیت باقیمانده: نامشخص'
                                        : `ظرفیت باقیمانده: ${section.capacity - section.enrolledCount} نفر`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Select / Deselect Action */}
                            <div className="vh-offering-actions flex items-center gap-2 self-end sm:self-center shrink-0">
                              {isSelected ? (
                                <button
                                  onClick={() => onToggleScheduleOffering(section.offeringId)}
                                  className="min-h-11 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl transition-all bg-rose-600 hover:bg-rose-700 text-white shadow-xs active:scale-95"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                  <span>حذف از برنامه</span>
                                </button>
                              ) : !isSelectable ? (
                                <button
                                  disabled={true}
                                  title={section.primaryReason || 'عدم احراز شرایط اخذ درس'}
                                  className="min-h-11 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-300 dark:border-slate-700 select-none opacity-80"
                                >
                                  <XCircle className="w-3.5 h-3.5 text-rose-500" />
                                  <span>غیرقابل اخذ</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => onToggleScheduleOffering(section.offeringId)}
                                  className="min-h-11 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl transition-all bg-teal-700 hover:bg-teal-800 text-white shadow-xs active:scale-95"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>اخذ این گروه</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

    </div>
  );
};
