import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { catalogSearchKey } from '../utils/catalog-search';
import type { CourseEligibilityResult, CourseRecommendation } from '../types';
import { canPrioritizeOffering } from '../domain/student-flow-stage';

interface BasketCourse {
  id: string;
  name: string;
  code: string;
  units: number;
  suggestedSemester?: number | null;
}

const emptyCatalog: readonly BasketCourse[] = [];
const invalidCatalogMessage = 'فهرست درس‌های چارت ناقص یا ناسازگار است.';

function isWishlistCatalog(data: unknown): data is BasketCourse[] {
  if (!Array.isArray(data)) return false;
  const ids = new Set<string>();
  for (const raw of data) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const { id, name, code, units, suggestedSemester } = raw as Record<string, unknown>;
    if (typeof id !== 'string' || !id.trim() || ids.has(id) ||
        typeof name !== 'string' || !name.trim() || typeof code !== 'string' ||
        typeof units !== 'number' || !Number.isFinite(units) || units < 0 ||
        (suggestedSemester != null && (typeof suggestedSemester !== 'number' || !Number.isFinite(suggestedSemester)))) return false;
    ids.add(id);
  }
  return true;
}

interface Props {
  curriculumId: string | null;
  wishlistCourseIds: string[];
  evaluations: CourseEligibilityResult[];
  recommendations: CourseRecommendation[];
  onSave: (ids: string[]) => Promise<boolean>;
  courseFirst?: boolean;
  onSavingChange?: (busy: boolean) => void;
  locked?: boolean;
  academicMaxUnits?: number | null;
}

/** A wish list is NOT a registered plan. It can contain more units than a
 * student may ultimately take, allowing meaningful comparison before section choice. */
export const StudentWishlistBuilder: React.FC<Props> = ({
  curriculumId, wishlistCourseIds, evaluations, recommendations, onSave, courseFirst = false, onSavingChange, locked = false, academicMaxUnits,
}) => {
  const [catalogResult, setCatalogResult] = useState<{ chartId: string; courses?: BasketCourse[]; error?: string } | null>(null);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [saveError, setSaveError] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    setCatalogResult(null);
    if (!curriculumId) return;
    void apiRequest<unknown>('/api/student/wishlist/catalog')
      .then(response => {
        if (!active) return;
        if (response.success) {
          // A partial catalog can make real saved selections look obsolete.
          setCatalogResult(isWishlistCatalog(response.data)
            ? { chartId: curriculumId, courses: response.data }
            : { chartId: curriculumId, error: invalidCatalogMessage });
        } else {
          setCatalogResult({ chartId: curriculumId, error: response.error || 'فهرست دروس چارت در دسترس نیست.' });
        }
      })
      .catch(() => {
        if (active) setCatalogResult({ chartId: curriculumId, error: 'اتصال برای دریافت درس‌های چارت برقرار نشد.' });
      });
    return () => { active = false; };
  }, [curriculumId, catalogAttempt]);

  const retryCatalog = () => {
    setCatalogResult(null);
    setCatalogAttempt(attempt => attempt + 1);
  };

  const currentCatalog = catalogResult?.chartId === curriculumId ? catalogResult : null;
  const catalog = currentCatalog?.courses ?? emptyCatalog;
  const loading = Boolean(curriculumId && !currentCatalog);
  const error = !curriculumId ? 'ابتدا پرونده و چارت تحصیلی خود را تکمیل کن.' : currentCatalog?.error;

  const byId = useMemo(() => new Map(catalog.map(c => [c.id, c])), [catalog]);
  const offered = useMemo(() => new Set(evaluations.map(e => e.courseId)), [evaluations]);
  const evaluationsByCourse=useMemo(()=>{const map=new Map<string,CourseEligibilityResult[]>();for(const row of evaluations){const list=map.get(row.courseId)||[];list.push(row);map.set(row.courseId,list);}return map;},[evaluations]);
  const recByCourse = useMemo(() => new Map(recommendations.map(r => [r.courseId, r])), [recommendations]);
  const selected = wishlistCourseIds.map(id => byId.get(id)).filter((c): c is BasketCourse => !!c);
  const outdatedIds = currentCatalog?.courses ? wishlistCourseIds.filter(id => !byId.has(id)) : [];
  const editsDisabled = locked || saving || !currentCatalog?.courses || outdatedIds.length > 0;
  const totalUnits = selected.reduce((n, c) => n + c.units, 0);
  const searchKeys = useMemo(() => new Map(catalog.map(course => [
    course.id, [catalogSearchKey(course.name), catalogSearchKey(course.code)],
  ])), [catalog]);
  const normalized = catalogSearchKey(search);
  const available = catalog.filter(c => !wishlistCourseIds.includes(c.id) &&
    (!normalized || searchKeys.get(c.id)?.some(key => key.includes(normalized))))
    .sort((a, b) => (recByCourse.get(b.id)?.score ?? 0) - (recByCourse.get(a.id)?.score ?? 0) ||
      Number(a.suggestedSemester || 99) - Number(b.suggestedSemester || 99) ||
      a.name.localeCompare(b.name, 'fa'));

  const mutate = async (ids: string[]) => {
    if (locked || saving || !currentCatalog?.courses || ids.some(id => !byId.has(id))) return;
    setSaveError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      const saved = await onSave(ids);
      if (!saved) setSaveError('درس‌ها ذخیره نشدند؛ فهرست قبلی حفظ شده است.');
    } catch {
      setSaveError('ارتباط هنگام ذخیرهٔ درس‌ها برقرار نشد؛ دوباره تلاش کن.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  return (
    <section dir="rtl" aria-labelledby="wishlist-heading" className="space-y-4">
      <header className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-950 dark:bg-emerald-950/30">
        <h3 id="wishlist-heading" className="flex items-center gap-2 text-base font-extrabold text-emerald-950 dark:text-emerald-100">
          <BookOpenCheck className="h-5 w-5" aria-hidden="true" /> {courseFirst ? 'انتخاب درس و پیشنهاد هوشمند' : 'سبد علاقه‌مندی به درس‌ها'}
        </h3>
        <p className="mt-1 text-xs leading-7 text-emerald-950 dark:text-emerald-200">
          {courseFirst
            ? 'پیشنهادها، دلیل اولویت و وضعیت گروه‌ها را همین‌جا ببین و درس‌ها را یک بار انتخاب کن. استاد و ساعت را در مرحله بعد تعیین می‌کنی.'
            : <>این فقط فهرست درس‌هایی است که دوست داری بررسی کنی؛ حتی ۴۰ واحد یا بیشتر هم می‌توانی در آن نگه داری.
              این‌ها <strong>انتخاب واحد نهایی نیستند</strong>؛ پیش‌نیاز، ظرفیت، استاد، تداخل و سقف واحد هنگام ساخت برنامهٔ نهایی جداگانه بررسی می‌شوند.</>}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-200">
          {currentCatalog?.courses ? <>
            <span>{selected.length.toLocaleString('fa-IR')} {courseFirst ? 'درس انتخاب‌شده' : 'درس علاقه‌مندی'}</span>
            <span aria-hidden="true">·</span>
            <span>{totalUnits.toLocaleString('fa-IR')} واحد پیشنهادی، غیرالزام‌آور</span>
            {courseFirst&&<span>سقف این ترم: {typeof academicMaxUnits==='number'?academicMaxUnits.toLocaleString('fa-IR')+' واحد':'هنوز مشخص نیست'}</span>}
          </> : <>
            <span>{wishlistCourseIds.length.toLocaleString('fa-IR')} درس ذخیره‌شده</span>
            <span>جزئیات واحدها پس از دریافت چارت مشخص می‌شود.</span>
          </>}
        </div>
      </header>

      {saveError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs dark:border-rose-900 dark:bg-rose-950/30">{saveError}</p>}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-6 text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          <p role="alert">{error}</p>
          {currentCatalog?.error && (
            <button type="button" onClick={retryCatalog} className="rounded-lg border border-current px-3 py-1 font-bold">
              دریافت دوباره درس‌های چارت
            </button>
          )}
        </div>
      )}
      {!loading && !error && outdatedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <p>{outdatedIds.length.toLocaleString('fa-IR')} درس سبد متعلق به چارت فعلی نیست یا قبلاً پاس شده؛ هیچ‌چیز خودکار پاک نشده است. برای ویرایش سبد، اول این موارد را پاک کن.</p>
          <button type="button" disabled={saving || locked} onClick={() => void mutate(selected.map(item => item.id))}
            className="min-h-11 rounded-xl border border-amber-400 px-3 font-bold focus-visible:ring-2 focus-visible:ring-amber-500">
            پاک‌کردن موارد نامعتبر
          </button>
        </div>
      )}
      {loading && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">در حال دریافت درس‌های چارت…</p>}

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <h4 className="mb-3 text-sm font-bold">درس‌های قابل افزودن به سبد</h4>
          <label className="mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-slate-700">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)} aria-label="جست‌وجوی درس برای سبد"
              placeholder="جست‌وجوی نام یا کد درس" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <div className="max-h-[28rem] space-y-2 overflow-y-auto">
            {available.map(c => {
              const rec = recByCourse.get(c.id);
              const groups=evaluationsByCourse.get(c.id)||[];
              const selectable=groups.some(canPrioritizeOffering);
              const reason=groups.find(g=>g.primaryReason)?.primaryReason;
              return <div key={c.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold" title={c.name}>{c.name}</div>
                  <div className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
                    {c.units.toLocaleString('fa-IR')} واحد · {c.code}
                    {rec ? ' · اهمیت پیشنهادی: ' + ({ HIGH: 'زیاد', MEDIUM: 'متوسط', LOW: 'کم' }[rec.priority] || 'نامشخص') : ''}
                    {!offered.has(c.id) ? ' · گروه ارائه‌شده یافت نشد' : ''}
                  </div>
                  {courseFirst&&<div className="text-[11px] leading-5"><p className={selectable?'text-emerald-700 dark:text-emerald-300':'text-amber-800 dark:text-amber-200'}>{selectable?'گروه قابل انتخاب دارد':groups.length?'هیچ گروه قابل انتخاب تأیید نشده'+(reason?'؛ '+reason:''):'وضعیت اخذ نامشخص؛ گروه ارائه‌شده یافت نشد'}</p>{rec?.reasons?.length>0&&<p className="text-slate-600 dark:text-slate-300">{rec.reasons.slice(0,2).join(' · ')}</p>}</div>}
                </div>
                <button type="button" disabled={editsDisabled} onClick={() => void mutate([...wishlistCourseIds, c.id])}
                  aria-label={'افزودن ' + c.name + ' به سبد'}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" /></button>
              </div>;
            })}
            {currentCatalog?.courses && !available.length && <p className="p-4 text-xs text-slate-500">درسی با این نام پیدا نشد یا همه به سبد افزوده شده‌اند.</p>}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3 dark:border-emerald-950 dark:bg-slate-900">
          <h4 className="mb-3 text-sm font-bold">{courseFirst ? 'درس‌های انتخاب‌شده' : 'ترتیب علاقه‌مندی‌ها'}</h4>
          {courseFirst && <p className="mb-3 text-[11px] leading-6 text-slate-600 dark:text-slate-300">ترتیب نهایی را در صف مرحلهٔ بعد می‌چینی؛ اینجا فقط درس‌ها را اضافه یا حذف کن.</p>}
          <div className="max-h-[28rem] space-y-2 overflow-y-auto">
            {selected.map((c, index) => (
              <div key={c.id} className="flex min-w-0 items-center gap-2 rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-950/30">
                <span className="w-5 shrink-0 text-xs font-bold text-emerald-800 dark:text-emerald-300">{(index + 1).toLocaleString('fa-IR')}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold" title={c.name}>{c.name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{c.units.toLocaleString('fa-IR')} واحد</div>
                </div>
                {!courseFirst && <>
                <button type="button" disabled={editsDisabled || index === 0} aria-label={'بالابردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index-1], ids[index]] = [ids[index], ids[index-1]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp size={17} /></button>
                <button type="button" disabled={editsDisabled || index === selected.length - 1} aria-label={'پایین‌بردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index], ids[index+1]] = [ids[index+1], ids[index]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown size={17} /></button>
                </>}
                <button type="button" disabled={editsDisabled} aria-label={'حذف ' + c.name + ' از سبد'}
                  onClick={() => void mutate(wishlistCourseIds.filter(id => id !== c.id))}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"><Trash2 size={17} /></button>
              </div>
            ))}
            {currentCatalog?.courses && !selected.length && <p className="p-4 text-xs leading-7 text-slate-500">هنوز درسی اضافه نکرده‌ای. از فهرست کناری شروع کن؛ این کار هیچ درسی را در آموزشیار ثبت نمی‌کند.</p>}
          </div>
        </div>
      </div>
    </section>
  );
};
