import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { StudentCourseCreditOverview } from './StudentCourseCreditOverview';
import { discoverCourses, matchesDiscoveryFilter, candidateCreditSummary, type CourseDiscoveryFilter } from '../domain/student-course-discovery';
import type { CourseEligibilityResult, CourseRecommendation } from '../types';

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
  const [filter,setFilter] = useState<CourseDiscoveryFilter>('all');
  const pendingSave = useRef(false);
  const selectedHeading=useRef<HTMLHeadingElement>(null);
  const catalogHeading=useRef<HTMLHeadingElement>(null);
  const focusHeading=(target:React.RefObject<HTMLHeadingElement|null>)=>{target.current?.focus({preventScroll:true});target.current?.scrollIntoView({block:'start',behavior:'auto'});};
  useEffect(() => {
    let active = true;
    setCatalogResult(null);
    if (!curriculumId) return;
    const controller = new AbortController();
    void apiRequest<unknown>('/api/student/wishlist/catalog',{signal:controller.signal})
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
    return () => { active = false; controller.abort(); };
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
  const selected = wishlistCourseIds.map(id => byId.get(id)).filter((c): c is BasketCourse => !!c);
  const outdatedIds = currentCatalog?.courses ? wishlistCourseIds.filter(id => !byId.has(id)) : [];
  const editsDisabled = locked || saving || !currentCatalog?.courses || outdatedIds.length > 0;
  const credit = candidateCreditSummary(currentCatalog?.courses ?? null,wishlistCourseIds,academicMaxUnits);
  const discovered = useMemo(()=>discoverCourses(catalog,wishlistCourseIds,evaluations,recommendations,search),
    [catalog,wishlistCourseIds,evaluations,recommendations,search]);
  const filters: {id:CourseDiscoveryFilter;label:string}[] = [
    {id:'all',label:'همه'},
    {id:'recommended',label:'دارای پیشنهاد'},
    {id:'selectable',label:'گروه قابل انتخاب'},
    {id:'unconfirmed',label:'بدون گروه تأییدشده'},
    {id:'not-offered',label:'بدون ارائه در داده‌ها'},
  ];
  const available = discovered.filter(row=>matchesDiscoveryFilter(row,filter));

  const mutate = async (ids: string[]) => {
    if (locked || saving || pendingSave.current || !currentCatalog?.courses || ids.some(id => !byId.has(id))) return;
    pendingSave.current = true;
    setSaveError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      const saved = await onSave(ids);
      if (!saved) setSaveError('درس‌ها ذخیره نشدند؛ فهرست قبلی حفظ شده است.');
    } catch {
      setSaveError('ارتباط هنگام ذخیرهٔ درس‌ها برقرار نشد؛ دوباره تلاش کن.');
    } finally {
      pendingSave.current = false;
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  return (
    <section dir="rtl" aria-labelledby="wishlist-heading" className="dc-course-workbench space-y-4">
      <header className="dc-course-intro rounded-2xl border p-4 sm:p-5">
        <h3 id="wishlist-heading" className="dc-display-title flex items-center gap-2 text-lg font-extrabold text-slate-950 dark:text-white">
          <BookOpenCheck className="h-5 w-5" aria-hidden="true" /> {courseFirst ? 'انتخاب درس و پیشنهاد هوشمند' : 'سبد علاقه‌مندی به درس‌ها'}
        </h3>
        <p className="mt-1 text-xs leading-7 text-slate-600 dark:text-slate-300">
          {courseFirst
            ? 'پیشنهادها، دلیل اولویت و وضعیت گروه‌ها را همین‌جا ببین و درس‌ها را یک بار انتخاب کن. استاد و ساعت را در مرحله بعد تعیین می‌کنی.'
            : <>این فقط فهرست درس‌هایی است که دوست داری بررسی کنی؛ حتی ۴۰ واحد یا بیشتر هم می‌توانی در آن نگه داری.
              این‌ها <strong>انتخاب واحد نهایی نیستند</strong>؛ پیش‌نیاز، ظرفیت، استاد، تداخل و سقف واحد هنگام ساخت برنامهٔ نهایی جداگانه بررسی می‌شوند.</>}
        </p>
        {courseFirst?<StudentCourseCreditOverview count={wishlistCourseIds.length} units={credit.units} limit={credit.limit} delta={credit.delta} canReview={Boolean(currentCatalog?.courses)} onReview={()=>focusHeading(selectedHeading)}/>:<>        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-200">
          {currentCatalog?.courses ? <>
            <span>{selected.length.toLocaleString('fa-IR')} {courseFirst ? 'درس انتخاب‌شده' : 'درس علاقه‌مندی'}</span>
            <span aria-hidden="true">·</span>
            <span>{credit.units===null?'جمع واحدها نامشخص است':credit.units.toLocaleString('fa-IR')+' واحد پیشنهادی، غیرالزام‌آور'}</span>
            {courseFirst&&<span>سقف این ترم: {credit.limit===null?'هنوز مشخص نیست':credit.limit.toLocaleString('fa-IR')+' واحد'}</span>}
          </> : <>
            <span>{wishlistCourseIds.length.toLocaleString('fa-IR')} درس ذخیره‌شده</span>
            <span>جزئیات واحدها پس از دریافت چارت مشخص می‌شود.</span>
          </>}
        </div>
        </>}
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

      <div className="dc-course-columns grid min-w-0 items-start gap-4">
        <div className="dc-course-panel min-w-0 rounded-2xl border p-3 sm:p-4">
          <h4 ref={catalogHeading} tabIndex={-1} className="dc-course-anchor mb-3 text-base font-bold">درس‌های قابل افزودن به سبد</h4>
          <label className="dc-course-search mb-3 flex min-h-11 items-center gap-2 rounded-xl border px-3">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)} aria-label="جست‌وجوی درس برای سبد"
              placeholder="جست‌وجوی نام یا کد درس" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          {currentCatalog?.courses && <>
            <div role="group" aria-label="فیلتر وضعیت درس‌ها" className="mb-2 flex flex-wrap gap-1.5">
              {filters.map(item=><button key={item.id} type="button" aria-pressed={filter===item.id} onClick={()=>setFilter(item.id)}
                className={`min-h-11 rounded-xl border px-2.5 text-xs font-bold focus-visible:ring-2 ${filter===item.id?'border-teal-700 bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950':'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                {item.label} ({discovered.filter(row=>matchesDiscoveryFilter(row,item.id)).length.toLocaleString('fa-IR')})
              </button>)}
            </div>
            <p role="status" className="mb-2 text-xs text-slate-600 dark:text-slate-300">{available.length.toLocaleString('fa-IR')} درس در نتیجه جست‌وجو و فیلتر</p>
          </>}
          <div className="space-y-2.5">
            {available.map(({course:c,recommendation:rec,groups,availability}) => {
              const selectable=availability==='selectable';
              const reason=groups.find(g=>g.primaryReason)?.primaryReason;
              return <article key={c.id} className="dc-course-card grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-2xl border p-3" data-availability={availability}>
                <div className="min-w-0 flex-1">
                  <div className="break-words text-sm font-extrabold leading-7 [overflow-wrap:anywhere]" title={c.name}>{c.name}</div>
                  <div className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
                    {c.units.toLocaleString('fa-IR')} واحد · <bdi>{c.code}</bdi>
                    {rec ? ' · اهمیت پیشنهادی: ' + ({ HIGH: 'زیاد', MEDIUM: 'متوسط', LOW: 'کم' }[rec.priority] || 'نامشخص') : ''}
                    
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs leading-6"><span className="dc-course-state rounded-lg px-2 py-0.5">{selectable?'گروه قابل انتخاب دارد':groups.length?'هیچ گروه قابل انتخاب تأیید نشده':'گروه ارائه‌شده یافت نشد'}</span>{rec&&<span className="dc-course-path rounded-lg px-2 py-0.5">{rec.unlockedFutureCoursesCount.toLocaleString('fa-IR')} درس در مسیر آینده</span>}</div>
                  {!selectable&&reason&&<p className="mt-1 break-words text-xs leading-6 text-amber-900 dark:text-amber-200">{reason}</p>}
                </div>
                <button type="button" disabled={editsDisabled} onClick={() => void mutate([...wishlistCourseIds, c.id])}
                  aria-label={'افزودن ' + c.name + ' به سبد'}
                  className="dc-primary-action flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" /></button>
                  <div className="col-span-2 text-xs leading-6">
                  {rec&&((rec.trackPaths?.length??0)>0||rec.unlockedCourseNames.length>0)&&<details className="mt-1 rounded-lg bg-slate-50 p-2 dark:bg-slate-800"><summary className="min-h-11 cursor-pointer font-bold text-teal-900 dark:text-teal-200">چرا این درس اولویت دارد؟</summary>
                    <p className="text-xs leading-6">وابستگی‌های پیش‌نیازی بر اساس چارت ثبت‌شده‌اند؛ به معنی مجوز اخذ یا تضمین ارائه درس در ترم آینده نیستند.</p>
                    {rec.trackPaths?.length?rec.trackPaths.map(path=><div key={path.trackId??'common'} className="mt-2 border-t border-slate-200 pt-2 dark:border-slate-700"><strong>{path.trackName} · {path.downstreamCount.toLocaleString('fa-IR')} درس در مسیر آینده</strong>{path.downstreamNames.length>0&&<p className="break-words">{path.downstreamNames.join('، ')}</p>}</div>):<p className="break-words">{rec.unlockedCourseNames.join('، ')}</p>}
                    {rec.reasons.map((reason,index)=><p key={index}>{reason}</p>)}
                  </details>}
                  {rec&&!(rec.trackPaths?.length||rec.unlockedCourseNames.length)&&rec.reasons.length>0&&<p className="text-slate-600 dark:text-slate-300">{rec.reasons.slice(0,2).join(' · ')}</p>}
                  </div>
              </article>;
            })}
            {currentCatalog?.courses && !available.length && <p className="p-4 text-xs text-slate-500">درسی با جست‌وجو و فیلتر فعلی پیدا نشد یا همه به سبد افزوده شده‌اند.</p>}
          </div>
        </div>
        <div className="dc-course-panel dc-course-selected min-w-0 rounded-2xl border p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h4 ref={selectedHeading} tabIndex={-1} className="dc-course-anchor text-base font-bold">{courseFirst ? 'درس‌های انتخاب‌شده' : 'ترتیب علاقه‌مندی‌ها'}</h4>{courseFirst&&<button type="button" onClick={()=>focusHeading(catalogHeading)} className="dc-secondary-action min-h-11 rounded-xl px-3 text-xs font-bold">بازگشت به فهرست دروس</button>}</div>
          {courseFirst && <p className="mb-3 text-[11px] leading-6 text-slate-600 dark:text-slate-300">ترتیب نهایی را در صف مرحلهٔ بعد می‌چینی؛ اینجا فقط درس‌ها را اضافه یا حذف کن.</p>}
          <div className="space-y-2">
            {selected.map((c, index) => (
              <div key={c.id} className="flex min-w-0 items-center gap-2 rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-950/30">
                <span className="w-5 shrink-0 text-xs font-bold text-emerald-800 dark:text-emerald-300">{(index + 1).toLocaleString('fa-IR')}</span>
                <div className="min-w-0 flex-1">
                  <div className="break-words text-sm font-bold [overflow-wrap:anywhere]" title={c.name}>{c.name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{c.units.toLocaleString('fa-IR')} واحد</div>
                </div>
                {!courseFirst && <>
                <button type="button" disabled={editsDisabled || index === 0} aria-label={'بالابردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index-1], ids[index]] = [ids[index], ids[index-1]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp size={17} /></button>
                <button type="button" disabled={editsDisabled || index === selected.length - 1} aria-label={'پایین‌بردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index], ids[index+1]] = [ids[index+1], ids[index]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown size={17} /></button>
                </>}
                <button type="button" disabled={editsDisabled} aria-label={'حذف ' + c.name + ' از سبد'}
                  onClick={() => void mutate(wishlistCourseIds.filter(id => id !== c.id))}
                  className="grid min-h-11 min-w-11 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"><Trash2 size={17} /></button>
              </div>
            ))}
            {currentCatalog?.courses && !selected.length && <p className="p-4 text-xs leading-7 text-slate-500">هنوز درسی اضافه نکرده‌ای. از فهرست درس‌ها شروع کن؛ این کار هیچ درسی را در سامانه معیار ثبت نمی‌کند.</p>}
          </div>
        </div>
      </div>
    </section>
  );
};
