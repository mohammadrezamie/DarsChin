// ============================================================================
// DARSCHYN (درس‌چین) - Smart Course Recommendation Engine Panel
// ============================================================================

import React, { useState } from 'react';
import {
  Sparkles,
  Zap,
  CheckCircle2,
  Plus,
  Minus,
  TrendingUp,
  Clock,
  User,
} from 'lucide-react';
import { CourseRecommendation, CourseEligibilityResult } from '../types';
import { catalogSearchKey } from '../utils/catalog-search';
import {CourseRecommendationsPanel} from './CourseRecommendationsPanel';

export type RecommendationSelectionFilter = 'all' | 'selected' | 'unselected';
export type RecommendationPriorityFilter = 'all' | CourseRecommendation['priority'];

/** Presentation filter only; preserves engine ranking, group identity and input order. */
export function filterRecommendationRows(
  recommendations: readonly CourseRecommendation[], selectedOfferingIds: readonly string[],
  search: string, priority: RecommendationPriorityFilter, selection: RecommendationSelectionFilter,
): CourseRecommendation[] {
  const query = catalogSearchKey(search);
  const selected = new Set(selectedOfferingIds);
  return recommendations.filter(rec => {
    const inPlan = Boolean(rec.offeringId && selected.has(rec.offeringId));
    return (priority === 'all' || rec.priority === priority) &&
      (selection === 'all' || (selection === 'selected' ? inPlan : !inPlan)) &&
      (!query || [rec.courseName, rec.courseCode].some(value => catalogSearchKey(value).includes(query)));
  });
}

export interface RecommendationsPanelProps {
  courseFirst?: boolean;
  locked?: boolean;
  analysisRefreshing?: boolean;
  onOpenSchedule?: () => void;
  recommendations: CourseRecommendation[];
  evaluations: CourseEligibilityResult[];
  selectedOfferingIds: string[];
  onToggleScheduleOffering: (offeringId: string) => void;
  /** Non-binding demand history: never blocks course selection. */
  demandCourseIds?: string[];
  demandSurveyAvailable?: boolean;
  onOpenDemand?: () => void;
}

const LegacyRecommendationsPanel: React.FC<RecommendationsPanelProps> = ({
  recommendations,
  evaluations,
  selectedOfferingIds,
  onToggleScheduleOffering,
  demandCourseIds = [],
  demandSurveyAvailable = false,
  onOpenDemand,
  locked=false,
  analysisRefreshing=false,
}) => {
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState<RecommendationPriorityFilter>('all');
  const [selection, setSelection] = useState<RecommendationSelectionFilter>('all');
  const filtered = filterRecommendationRows(recommendations, selectedOfferingIds, search, priority, selection);
  const filterActive = Boolean(search) || priority !== 'all' || selection !== 'all';
  const resetFilters = () => { setSearch(''); setPriority('all'); setSelection('all'); };
  const getPriorityBadge = (priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW') => {
    switch (priority) {
      case 'CRITICAL':
        return (
          <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
            اولویت حیاتی (مسیر بحرانی)
          </span>
        );
      case 'HIGH':
        return (
          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            اولویت بالا
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-300 dark:border-teal-900">
            اولویت متوسط
          </span>
        );
      case 'LOW':
        return (
          <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
            اولویت عادی
          </span>
        );
    }
  };

  return (
    <div className="space-y-4 vh-recommendations" data-student-recommendations>
      {/* Header Explanatory Box */}
      <div className="vh-recommendation-intro p-5 bg-liquid-glass rounded-3xl shadow-xs border border-teal-200/60 dark:border-teal-900/40">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-md shadow-teal-600/25 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              پیشنهادات هوشمند انتخاب واحد بر اساس چارت مصوب
            </h3>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              پیشنهادها بر اساس چارت، پیش‌نیازها و وضعیت تحصیلی مرتب شده‌اند؛ امتیاز اولویت به معنای مجوز ثبت رسمی نیست.
            </span>
          </div>
        </div>
      </div>

      {demandSurveyAvailable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-xs leading-6 text-teal-950 dark:border-teal-950 dark:bg-teal-950/40 dark:text-teal-200">
          <span>نشانگر نیازسنجی فقط یادآوری است؛ حتی درسی که درخواست ندادی را می‌توانی طبق قوانین انتخاب واحد بررسی و انتخاب کنی.</span>
          {onOpenDemand && <button type="button" onClick={onOpenDemand} className="min-h-10 rounded-xl border border-teal-400 px-3 font-bold">رفتن به نیازسنجی</button>}
        </div>
      )}
      {recommendations.length > 0 && <div className="vh-recommendation-tools rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="vh-records-filters grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="vh-records-field">
            <span>جست‌وجوی پیشنهادها</span>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="نام یا کد درس"
              className="min-h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700" />
          </label>
          <label className="vh-records-field">
            <span>اولویت پیشنهاد</span>
            <select value={priority} onChange={event => setPriority(event.target.value as RecommendationPriorityFilter)}
              className="min-h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700">
              <option value="all">همه اولویت‌ها</option><option value="HIGH">اولویت بالا</option>
              <option value="MEDIUM">اولویت متوسط</option><option value="LOW">اولویت عادی</option>
            </select>
          </label>
          <label className="vh-records-field">
            <span>وضعیت در برنامه</span>
            <select value={selection} onChange={event => setSelection(event.target.value as RecommendationSelectionFilter)}
              className="min-h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700">
              <option value="all">همه پیشنهادها</option><option value="selected">در برنامه</option><option value="unselected">خارج از برنامه</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{filtered.length.toLocaleString('fa-IR')} پیشنهاد از {recommendations.length.toLocaleString('fa-IR')} مورد</p>
          {filterActive && <button type="button" onClick={resetFilters} className="vh-records-clear min-h-11 rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700">پاک کردن فیلترهای پیشنهاد</button>}
        </div>
      </div>}
      {recommendations.length === 0 ? (
        <div className="p-12 text-center bg-liquid-glass rounded-3xl">
          <p className="text-xs text-slate-500">
            در حال حاضر هیچ پیشنهاد اولویت‌داری برای دروس ارائه‌شده قابل استخراج نیست یا تمام دروس گذرانده شده‌اند.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="vh-recommendation-empty rounded-2xl border border-slate-200 p-6 text-sm dark:border-slate-700" role="status">پیشنهادی با این فیلترها پیدا نشد. فیلترها را تغییر بده.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filtered.map((rec) => {
            const evalResult = evaluations.find(e => e.offeringId === rec.offeringId);
            const isSelected = rec.offeringId ? selectedOfferingIds.includes(rec.offeringId) : false;

            return (
              <article
                key={rec.offeringId || rec.courseId}
                data-recommendation-row data-priority={rec.priority} data-selected={isSelected}
                className={`vh-recommendation-row p-5 bg-liquid-glass rounded-3xl transition-all shadow-xs border ${
                  isSelected
                    ? 'border-teal-600 ring-2 ring-teal-600/20'
                    : 'border-white/40 dark:border-slate-800/60 hover:border-teal-300 dark:hover:border-teal-800'
                }`}
              >
                <div className="vh-recommendation-layout flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h4 className="vh-recommendation-name text-base font-bold text-slate-900 dark:text-white">{rec.courseName}</h4>
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      {getPriorityBadge(rec.priority)}
                      {demandSurveyAvailable && (
                        <span className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${demandCourseIds.includes(rec.courseId)
                          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                          {demandCourseIds.includes(rec.courseId) ? 'در نیازسنجی درخواست داده بودی' : 'در نیازسنجی درخواست نداده بودی'}
                        </span>
                      )}
                      <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        کد: <bdi dir="ltr">{rec.courseCode}</bdi>
                      </span>
                      {evalResult && (
                        <span className="text-xs px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-medium">
                          گروه <bdi dir="auto">{evalResult.groupCode}</bdi>
                        </span>
                      )}
                      <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {rec.units} واحد ({rec.category})
                      </span>
                    </div>

                    {/* Reasons list */}
                    <div className="space-y-1 mb-3">
                      {rec.reasons.map((r, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{r}</span>
                        </div>
                      ))}
                    </div>

                    {/* Instructor and schedule info */}
                    {evalResult && (
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                        <div className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>استاد: {evalResult.instructor || 'نامشخص'}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {evalResult.dayOfWeek} (<bdi dir="ltr">{evalResult.startTime}</bdi> تا <bdi dir="ltr">{evalResult.endTime}</bdi>)
                          </span>
                        </div>
                        {evalResult.capacity !== undefined && (
                          <div className="text-[11px] text-slate-500">
                            ظرفیت کل: {evalResult.capacity} نفر (ثبت‌نام: {evalResult.enrolledCount})
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions & Score */}
                  <div className="vh-recommendation-actions flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                    <div className="text-left">
                      <span className="text-[11px] text-slate-500 block">امتیاز اولویت چارت</span>
                      <span className="text-xl font-black text-teal-700 dark:text-teal-400">
                        {rec.score} <span className="text-xs font-normal">امتیاز</span>
                      </span>
                    </div>

                    {rec.offeringId && (
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        disabled={locked||analysisRefreshing}
                        onClick={() => onToggleScheduleOffering(rec.offeringId!)}
                        className={`vh-recommendation-action min-h-11 flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                          isSelected
                            ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                            : 'bg-teal-700 hover:bg-teal-800 text-white shadow-xs'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Minus className="w-3.5 h-3.5" />
                            حذف از برنامه
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            افزودن به برنامه
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** Product workspace uses course-first comparison; retain legacy contracts. */
export const RecommendationsPanel:React.FC<RecommendationsPanelProps>=(props)=>props.courseFirst?<CourseRecommendationsPanel {...props}/>:<LegacyRecommendationsPanel {...props}/>;
