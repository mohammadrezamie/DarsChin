// ============================================================================
// DARSCHYN (درس‌چین) - Passed Courses Manager Component
// ============================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Search,
  Plus,
  Trash2,
  BookOpen,
  Award,
  Filter,
  CheckCircle2,
  Sparkles,
  Layers,
  ListFilter,
  Check,
  RotateCcw,
} from 'lucide-react';
import { Course, CourseCategory, StudentPassedCourse } from '../types';
import { apiRequest } from '../utils/api';
import { catalogSearchKey } from '../utils/catalog-search';

interface EnrichedPassedCourse extends StudentPassedCourse {
  course?: Course;
}

interface PassedCoursesManagerProps {
  onPassedCoursesChanged?: () => void;
}

export const PassedCoursesManager: React.FC<PassedCoursesManagerProps> = ({
  onPassedCoursesChanged,
}) => {
  const [snapshot, setSnapshot] = useState<{
    passedCourses: EnrichedPassedCourse[];
    allCourses: Course[];
    totalUnits: number;
  } | null>(null);
  const { passedCourses = [], allCourses = [], totalUnits = 0 } = snapshot ?? {};

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CourseCategory | 'all'>('all');
  const [viewMode, setViewMode] = useState<'checklist' | 'table'>('checklist');
  const [completionFilter, setCompletionFilter] = useState<'all' | 'passed' | 'unmarked'>('all');

  const [selectedCourseIdToAdd, setSelectedCourseIdToAdd] = useState('');
  const [gradeInput, setGradeInput] = useState('');
  const [attemptStatus, setAttemptStatus] = useState<'PASSED' | 'FAILED' | 'ABSENT'>('FAILED');
  const [mutationError, setMutationError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<'read' | 'write' | null>('read');
  const operation = useRef(false);
  const dashboardRefreshPending = useRef(false);

  const readSnapshot = useCallback(async () => {
    try {
      const [history, catalogue] = await Promise.all([
        apiRequest<{ passedCourses: EnrichedPassedCourse[]; totalUnits: number }>('/api/student/passed-courses'),
        apiRequest<Course[]>('/api/academic/courses'),
      ]);
      if (history.success && catalogue.success && history.data &&
        Array.isArray(history.data.passedCourses) && Number.isFinite(history.data.totalUnits) &&
        Array.isArray(catalogue.data)) {
        setSnapshot({
          passedCourses: history.data.passedCourses,
          totalUnits: history.data.totalUnits,
          allCourses: catalogue.data,
        });
        setLoadError(false);
        return true;
      }
    } catch {
      // A lazy demo module can fail before the live API wrapper is called.
    }
    setLoadError(true);
    return false;
  }, []);

  const refreshSnapshot = useCallback(async () => {
    if (operation.current) return false;
    operation.current = true;
    setBusy('read');
    try {
      return await readSnapshot();
    } finally {
      operation.current = false;
      setBusy(null);
    }
  }, [readSnapshot]);

  useEffect(() => {
    void refreshSnapshot();
  }, [refreshSnapshot]);

  const notifyDashboard = () => {
    if (!dashboardRefreshPending.current) return;
    dashboardRefreshPending.current = false;
    onPassedCoursesChanged?.();
  };

  const retryRead = async () => {
    if (await refreshSnapshot()) notifyDashboard();
  };

  const canEdit = snapshot !== null && !loadError && busy === null;
  const mutate = async (endpoint: string, options: RequestInit, verb: 'add' | 'remove', onConfirmed?: () => void) => {
    if (!canEdit || operation.current) return;
    operation.current = true;
    setBusy('write');
    setMutationError('');
    try {
      const res = await apiRequest(endpoint, options).catch(() => ({ success: false, error: '' }));
      if (res.success) {
        onConfirmed?.();
      } else {
        const warning = verb === 'add' ? 'نتیجهٔ ثبت سابقه تأیید نشد.' : 'نتیجهٔ حذف سابقه تأیید نشد.';
        setMutationError(res.error ? warning + ' ' + res.error : warning);
      }
      // A response can be lost after a write. Re-read records, never replay the write.
      dashboardRefreshPending.current = true;
      if (await readSnapshot()) notifyDashboard();
    } finally {
      operation.current = false;
      setBusy(null);
    }
  };

  const handleAddPassedCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseIdToAdd) return;
    await mutate('/api/student/passed-courses', {
      method: 'POST',
      body: JSON.stringify({
        courseId: selectedCourseIdToAdd,
        grade: gradeInput.trim() ? Number(gradeInput) : undefined,
        status: attemptStatus,
      }),
    }, 'add', () => {
      setSelectedCourseIdToAdd('');
      setGradeInput('');
      setAttemptStatus('FAILED');
    });
  };

  const handleToggleCoursePassed = async (courseId: string) => {
    const existing = passedCourses.find(pc => pc.courseId === courseId && isPassedAttempt(pc));
    if (existing) {
      await mutate('/api/student/passed-courses/' + encodeURIComponent(existing.id), { method: 'DELETE' }, 'remove');
    } else {
      await mutate('/api/student/passed-courses', {
        method: 'POST',
        body: JSON.stringify({ courseId }),
      }, 'add');
    }
  };

  const handleRemove = async (id: string) => {
    if (!canEdit || operation.current || !confirm('آیا از حذف این سابقهٔ درسی مطمئن هستید؟')) return;
    await mutate('/api/student/passed-courses/' + encodeURIComponent(id), { method: 'DELETE' }, 'remove');
  };

  // Filter available courses not yet passed for the dropdown
  const isPassedAttempt = (pc: EnrichedPassedCourse) => pc.status !== 'FAILED' && pc.status !== 'ABSENT' &&
    (pc.grade === undefined || pc.grade >= 10);
  const passedIds = new Set(passedCourses.filter(isPassedAttempt).map((pc) => pc.courseId));
  const availableToPass = allCourses.filter((c) => !passedIds.has(c.id));

  const query = catalogSearchKey(searchQuery);
  const matchesFilters = (course?: Course) =>
    (selectedCategory === 'all' || course?.category === selectedCategory) &&
    (!query || [course?.name, course?.code].some(value =>
      value !== undefined && catalogSearchKey(value).includes(query)));
  const filteredPassed = passedCourses.filter(record => matchesFilters(record.course));
  const checklistCourses = allCourses.filter(course => matchesFilters(course) &&
    (completionFilter === 'all' || (completionFilter === 'passed' ? passedIds.has(course.id) : !passedIds.has(course.id))));
  const visibleCount = viewMode === 'checklist' ? checklistCourses.length : filteredPassed.length;
  const filterActive = Boolean(searchQuery) || selectedCategory !== 'all' || (viewMode === 'checklist' && completionFilter !== 'all');
  const clearFilters = () => { setSearchQuery(''); setSelectedCategory('all'); setCompletionFilter('all'); };

  return (
    <div className="space-y-6 vh-records" data-student-records>
      <div role="status" className={busy ? 'text-sm text-slate-600 dark:text-slate-300' : 'sr-only'}>
        {busy === 'read' ? 'در حال دریافت سوابق تحصیلی…' : busy === 'write' ? 'در حال ثبت تغییر و بررسی سوابق…' : ''}
      </div>
      {loadError && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p role="alert" className="flex-1">{snapshot
            ? 'سوابق به‌روز نشد. آخرین اطلاعات تأییدشده فقط برای مشاهده نمایش داده می‌شود.'
            : 'دریافت سوابق تحصیلی ممکن نشد. برای دیدن فهرست دوباره تلاش کنید.'}</p>
          <button type="button" disabled={busy !== null} onClick={() => void retryRead()}
            className="min-h-11 rounded-lg border border-rose-300 px-3 font-semibold focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50">
            تلاش دوباره برای دریافت سوابق
          </button>
        </div>
      )}
      {mutationError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{mutationError}</p>}
      {snapshot && <>
      <div className="vh-records-summary flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm dark:border-emerald-900 dark:bg-emerald-950/20">
        <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-emerald-700 dark:text-emerald-300"/>
        <span className="font-bold text-slate-900 dark:text-white">{passedIds.size} درس پاس‌شده</span>
        <span className="text-slate-600 dark:text-slate-300">· {totalUnits} واحد گذرانده‌شده</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">فقط درس‌هایی را علامت بزن که واقعاً گذرانده‌ای.</span>
      </div>

      {/* Main Container with Tabs */}
      <div className="vh-records-panel p-5 sm:p-6 bg-liquid-glass rounded-3xl shadow-xs space-y-4">
        <div className="vh-records-toolbar flex flex-col sm:flex-row gap-3 sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              سوابق قبولی و مردودی من
            </h3>
            <div className="vh-records-views flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs">
              <button
                type="button"
                aria-pressed={viewMode === 'checklist'}
                onClick={() => setViewMode('checklist')}
                className={`min-h-11 px-3 py-1 rounded-lg font-medium transition-all ${
                  viewMode === 'checklist'
                    ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                چک‌لیست تعاملی
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`min-h-11 px-3 py-1 rounded-lg font-medium transition-all ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                لیست ثبت‌شده‌ها ({passedCourses.length})
              </button>
            </div>
          </div>

          <div className="vh-records-filters flex flex-wrap items-end gap-2">
            <label className="vh-records-field min-w-0 flex-1">
              <span>جست‌وجوی درس</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="جست‌وجو در سوابق تحصیلی"
                placeholder="جستجو در دروس..."
                className="min-h-11 w-full min-w-0 px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-white"
              />
            </label>
            <label className="vh-records-field">
              <span>گروه درس</span>
            <select
              aria-label="گروه درس در سوابق تحصیلی"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as CourseCategory | 'all')}
              className="min-h-11 max-w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-white"
            >
              <option value="all">همه گروه‌ها</option>
              <option value="عمومی">عمومی</option>
              <option value="پایه">پایه</option>
              <option value="اصلی">اصلی</option>
              <option value="تخصصی">تخصصی</option>
              <option value="اختیاری">اختیاری</option>
              <option value="آزمایشگاه">آزمایشگاه</option>
              <option value="پروژه">پروژه</option>
              <option value="کارآموزی">کارآموزی</option>
              <option value="سایر">سایر</option>
            </select>
            </label>
            {viewMode === 'checklist' && <label className="vh-records-field">
              <span>وضعیت ثبت قبولی</span>
              <select aria-label="وضعیت ثبت قبولی" value={completionFilter} onChange={e => setCompletionFilter(e.target.value as typeof completionFilter)}
                className="min-h-11 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900">
                <option value="all">همه درس‌ها</option>
                <option value="passed">قبولی ثبت‌شده</option>
                <option value="unmarked">بدون قبولی ثبت‌شده</option>
              </select>
            </label>}
            {filterActive && <button type="button" className="vh-records-clear min-h-11 rounded-xl border border-slate-200 px-3 text-xs font-semibold dark:border-slate-700" onClick={clearFilters}>پاک کردن فیلترها</button>}
          </div>
        </div>
        <p className="vh-records-count text-sm text-slate-600 dark:text-slate-300" role="status" data-record-results>{visibleCount.toLocaleString('fa-IR')} {viewMode === 'checklist' ? 'درس' : 'سابقه'} در فهرست</p>

        {/* CHECKLIST VIEW (Easy 1-click toggles) */}
        {viewMode === 'checklist' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              برای ثبت یا حذف هر درس از لیست گذرانده‌شده‌ها، کافیست روی کارت درس کلیک کنید:
            </p>
            {checklistCourses.length === 0 && (
              <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {allCourses.length === 0 ? 'هنوز درسی برای نمایش در فهرست موجود نیست.' : 'درسی با این جست‌وجو و گروه پیدا نشد.'}
              </p>
            )}
            <div className="vh-records-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto p-1">
              {checklistCourses.map((course) => {
                const isPassed = passedIds.has(course.id);
                return (
                  <button type="button"
                    key={course.id}
                    data-record-course-id={course.id}
                    aria-pressed={isPassed}
                    aria-label={(isPassed ? 'حذف قبولی ' : 'ثبت قبولی ') + course.name}
                    disabled={!canEdit}
                    onClick={() => void handleToggleCoursePassed(course.id)}
                    className={`vh-records-course w-full p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 text-right focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-50 ${
                      isPassed
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 shadow-xs'
                        : 'bg-white/50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/80 hover:border-teal-400 dark:hover:border-teal-600'
                    }`}
                  >
                    <div className="vh-records-course-copy min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {course.name}
                        </span>
                      </div>
                      <div className="vh-records-meta flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <bdi dir="ltr" className="font-mono">{course.code}</bdi>
                        <span>•</span>
                        <span>{course.units} واحد</span>
                        <span>•</span>
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {course.category}
                        </span>
                      </div>
                    </div>

                    <div className="vh-records-selection flex shrink-0 items-center gap-2">
                    <span className="vh-records-state text-xs font-semibold">{isPassed ? 'ثبت شده' : 'ثبت قبولی'}</span>
                    <div aria-hidden="true"
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        isPassed
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                      }`}
                    >
                      {isPassed ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TABLE VIEW */}
        {viewMode === 'table' && (
          <div role="region" aria-label="جدول سوابق ثبت‌شده" tabIndex={0} className="vh-records-table rounded-2xl border border-slate-200/80 dark:border-slate-700/80 overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300">
                <tr>
                  <th scope="col" className="py-2.5 px-3">کد درس</th>
                  <th scope="col" className="py-2.5 px-3">نام درس</th>
                  <th scope="col" className="py-2.5 px-3">تعداد واحد</th>
                  <th scope="col" className="py-2.5 px-3">نوع درس</th>
                  <th scope="col" className="py-2.5 px-3">نمره</th>
                  <th scope="col" className="py-2.5 px-3 text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filteredPassed.map((pc) => (
                  <tr key={pc.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-mono"><bdi dir="ltr">{pc.course?.code || '---'}</bdi></td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {pc.course?.name || 'درس ناشناخته'}
                    </td>
                    <td className="py-2.5 px-3">{pc.course?.units || '-'} واحد</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-[10px] font-medium">
                        {pc.course?.category || '---'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {pc.status === 'ABSENT' ? 'غیبت' : isPassedAttempt(pc) ? (pc.grade !== undefined && pc.grade !== null ? 'قبول · ' + pc.grade : 'قبول (بدون نمره)') : (pc.grade !== undefined && pc.grade !== null ? 'مردود · ' + pc.grade : 'مردود/غیبت')}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button" disabled={!canEdit}
                        onClick={() => void handleRemove(pc.id)}
                        aria-label={'حذف سابقهٔ ' + (pc.course?.name || 'درس ناشناخته')}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors disabled:opacity-50"
                        title="حذف این سابقهٔ درسی"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredPassed.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                      هیچ درسی با این مشخصات در کارنامه ثبت نشده است.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Advanced, optional attempt history; the one-tap checklist stays the default. */}
      <details className="vh-records-attempt rounded-2xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/20">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-amber-950 dark:text-amber-200">
          ثبت مردودی، غیبت یا قبولی با نمره
        </summary>
        <p className="mb-3 text-xs leading-6 text-amber-900 dark:text-amber-200">
          مثال: ممکن است «سیگنال‌وسیستم» را قبول شده باشی اما «ریاضی مهندسی» را مردود شده باشی.
          هر تلاش را جدا ثبت کن؛ مردودی باعث نمی‌شود درس قبولی به‌طور خودکار حذف شود.
        </p>
        <form onSubmit={handleAddPassedCourse} className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(8rem,1fr)_minmax(7rem,1fr)_auto] md:items-end">
          <label className="space-y-1 text-xs font-semibold">
            <span>نام درس</span>
            <select required disabled={!canEdit} value={selectedCourseIdToAdd} onChange={e => setSelectedCourseIdToAdd(e.target.value)}
              className="min-h-11 w-full min-w-0 rounded-xl border border-amber-200 bg-white px-3 text-slate-900 dark:border-amber-800 dark:bg-slate-900 dark:text-white">
              <option value="">انتخاب درس</option>
              {availableToPass.map(course => <option key={course.id} value={course.id}>{course.name} · {course.code}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold">
            <span>نتیجهٔ این تلاش</span>
            <select disabled={!canEdit} value={attemptStatus} onChange={e => { setAttemptStatus(e.target.value as 'PASSED' | 'FAILED' | 'ABSENT'); if (e.target.value === 'ABSENT') setGradeInput(''); }}
              className="min-h-11 w-full rounded-xl border border-amber-200 bg-white px-3 text-slate-900 dark:border-amber-800 dark:bg-slate-900 dark:text-white">
              <option value="FAILED">مردود شدم</option>
              <option value="PASSED">قبول شدم</option>
              <option value="ABSENT">غیبت داشتم</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold">
            <span>نمره (اختیاری)</span>
            <input type="number" inputMode="decimal" min="0" max="20" step="0.01"
              disabled={!canEdit || attemptStatus === 'ABSENT'}
              value={gradeInput} onChange={e => setGradeInput(e.target.value)} placeholder="مثلاً ۸٫۵"
              className="min-h-11 w-full rounded-xl border border-amber-200 bg-white px-3 text-slate-900 disabled:opacity-50 dark:border-amber-800 dark:bg-slate-900 dark:text-white" />
          </label>
          <button type="submit" disabled={!canEdit || !selectedCourseIdToAdd}
            className="min-h-11 rounded-xl bg-amber-700 px-4 text-xs font-bold text-white focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50">
            ثبت این تلاش
          </button>
        </form>
      </details>

      </>}
    </div>
  );
};
