import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { candidateCreditSummary, discoverCourses, effectiveCourseDiscoverySort, matchesDiscoveryFilter, previewWishlistAddition, summarizeSavedWishlist, type CourseDiscoveryFilter, type CourseDiscoverySort } from '../domain/student-course-discovery';
import type { CourseEligibilityResult, CourseRecommendation } from '../types';
const discoveryFilters:readonly {id:CourseDiscoveryFilter;label:string}[]=[
 {id:'all',label:'همه'}, {id:'recommended',label:'پیشنهادها'}, {id:'selectable',label:'گروه مجاز'},
 {id:'unconfirmed',label:'نیازمند بررسی'}, {id:'not-offered',label:'بدون گروه در گزارش'},
];

interface BasketCourse {
  id: string;
  name: string;
  code: string;
  units: number;
  suggestedSemester?: number | null;
}

const emptyCatalog: readonly BasketCourse[] = [];
const emptyEvaluations: CourseEligibilityResult[]=[];
const emptyRecommendations: CourseRecommendation[]=[];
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
  analysisRefreshing?: boolean;
}

/** A wish list is NOT a registered plan. It can contain more units than a
 * student may ultimately take, allowing meaningful comparison before section choice. */
export const StudentWishlistBuilder: React.FC<Props> = ({
  curriculumId, wishlistCourseIds, evaluations, recommendations, onSave, courseFirst = false, onSavingChange, locked = false, academicMaxUnits, analysisRefreshing = false,
}) => {
  const [catalogResult, setCatalogResult] = useState<{ chartId: string; courses?: BasketCourse[]; error?: string } | null>(null);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [saveError, setSaveError] = useState('');
  const [search, setSearch] = useState('');
  const [filter,setFilter]=useState<CourseDiscoveryFilter>('all');
  const [sort,setSort]=useState<CourseDiscoverySort>('priority');
  const discoveryHeading=useRef<HTMLHeadingElement>(null),savedHeading=useRef<HTMLHeadingElement>(null);
  const jumpTo=(target:HTMLHeadingElement|null)=>{target?.focus({preventScroll:true});target?.scrollIntoView({block:'start',behavior:'instant'});};
  const [saving, setSaving] = useState(false);
  const [batch,setBatch]=useState<{base:string[];ids:string[];catalog:readonly BasketCourse[]}|null>(null);
  const headingId=useId();
  const saveInFlight=useRef(false);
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

  const selected = wishlistCourseIds.map(id => byId.get(id)).filter((c): c is BasketCourse => !!c);
  const outdatedIds = currentCatalog?.courses ? wishlistCourseIds.filter(id => !byId.has(id)) : [];
  const editsDisabled = locked || saving || !currentCatalog?.courses || outdatedIds.length > 0;
  // A refresh invalidates recommendation and eligibility presentation, not
  // the saved basket. Do not rank with or reveal stale analysis in this state.
  const currentEvaluations=analysisRefreshing?emptyEvaluations:evaluations;
  const currentRecommendations=analysisRefreshing?emptyRecommendations:recommendations;
  const currentLimit=analysisRefreshing?null:academicMaxUnits;
  const activeSort=effectiveCourseDiscoverySort(sort,analysisRefreshing);
  const credits=candidateCreditSummary(currentCatalog?.courses??null,wishlistCourseIds,currentLimit);
  const discovered=useMemo(()=>discoverCourses(catalog,wishlistCourseIds,currentEvaluations,currentRecommendations,search,activeSort),[catalog,wishlistCourseIds,currentEvaluations,currentRecommendations,search,activeSort]);
  const activeFilter=courseFirst&&!analysisRefreshing?filter:'all';
  const available=discovered.filter(row=>matchesDiscoveryFilter(row,activeFilter));
  const counts=Object.fromEntries(discoveryFilters.map(item=>[item.id,discovered.filter(row=>matchesDiscoveryFilter(row,item.id)).length]));
  const fa=(n:number)=>n.toLocaleString('fa-IR');
  const savedSummary=useMemo(()=>summarizeSavedWishlist(catalog,wishlistCourseIds,currentEvaluations,currentRecommendations),[catalog,wishlistCourseIds,currentEvaluations,currentRecommendations]);
  const savedById=new Map(savedSummary.rows.map(row=>[row.course.id,row]));
  const batchCurrent=Boolean(batch&&batch.catalog===catalog&&JSON.stringify(batch.base)===JSON.stringify(wishlistCourseIds));
  const batchPreview=batchCurrent&&batch?previewWishlistAddition(catalog,wishlistCourseIds,batch.ids,currentLimit):null;
  const batchBlocked=editsDisabled||analysisRefreshing;
  const toggleBatch=(id:string)=>setBatch(old=>old&&old.catalog===catalog?{...old,ids:old.ids.includes(id)?old.ids.filter(x=>x!==id):[...old.ids,id]}:old);

  const mutate = async (ids: string[]) => {
    if (locked || saving || saveInFlight.current || !currentCatalog?.courses || ids.some(id => !byId.has(id))) return false;
    saveInFlight.current=true;
    setSaveError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      const saved = await onSave(ids);
      if (!saved) setSaveError('درس‌ها ذخیره نشدند؛ فهرست قبلی حفظ شده است.');
      return saved;
    } catch {
      setSaveError('ارتباط هنگام ذخیرهٔ درس‌ها برقرار نشد؛ دوباره تلاش کن.');
      return false;
    } finally {
      saveInFlight.current=false;
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  return (
    <section dir="rtl" aria-labelledby={headingId} className={"space-y-4"+(courseFirst?" vh-wishlist-workspace":"")}>
      <header className="vh-wishlist-intro rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-950 dark:bg-emerald-950/30">
        <h3 id={headingId} className="flex items-center gap-2 text-base font-extrabold text-emerald-950 dark:text-emerald-100">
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
            <span>{fa(new Set(wishlistCourseIds).size)} {courseFirst ? 'درس انتخاب‌شده' : 'درس علاقه‌مندی'}</span>
            <span aria-hidden="true">·</span>
            <span>{credits.units===null?'تعداد واحد نامشخص':fa(credits.units)+' واحد پیشنهادی، غیرالزام‌آور'}</span>
            {courseFirst&&<span>سقف این ترم: {credits.limit===null?'هنوز مشخص نیست':fa(credits.limit)+' واحد'}</span>}
          </> : <>
            <span>{wishlistCourseIds.length.toLocaleString('fa-IR')} درس ذخیره‌شده</span>
            <span>جزئیات واحدها پس از دریافت چارت مشخص می‌شود.</span>
          </>}
        </div>
        {courseFirst&&currentCatalog?.courses&&<div className="mt-3 border-t border-emerald-200 pt-2 dark:border-emerald-900">
          {credits.units!==null&&credits.limit!==null&&credits.limit>0&&<progress className="h-2 w-full accent-emerald-700 dark:accent-emerald-300" aria-label="نسبت واحدهای پیشنهادی به سقف ترم" max={credits.limit} value={Math.min(credits.units,credits.limit)}/>}
          <p role="status" className="text-xs leading-6 text-emerald-950 dark:text-emerald-200" data-candidate-credits>
            {credits.delta===null?'برای مقایسهٔ واحدها اطلاعات کامل لازم است.':credits.delta<0?fa(-credits.delta)+' واحد بیشتر از سقف فعلی در فهرست بررسی است.':fa(credits.delta)+' واحد فاصله تا سقف فعلی در فهرست بررسی.'}
            {' این مقایسه صرفاً مجموع واحدهای پیشنهادی است، نه مجوز اخذ یا محاسبهٔ قطعی سقف آموزشی.'}
          </p>
        </div>}
      </header>

      {courseFirst&&currentCatalog?.courses&&!analysisRefreshing&&<div className="vh-wishlist-summary" aria-label="وضعیت درس‌های ذخیره‌شده" data-wishlist-summary>{[["دارای گروه مجاز",savedSummary.selectable],["نیازمند بررسی",savedSummary.unconfirmed],["بدون گروه در گزارش",savedSummary.notOffered],["خارج از فهرست فعلی",savedSummary.missing.length]].map(([label,count])=><div key={label}><strong>{fa(Number(count))}</strong><span>{label}</span></div>)}</div>}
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

      {courseFirst&&currentCatalog?.courses&&<section className="vh-wishlist-batch" aria-label="افزودن چند درس" data-wishlist-batch>
        {!batch?<button type="button" disabled={batchBlocked} className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>setBatch({base:[...wishlistCourseIds],ids:[],catalog})}>انتخاب چند درس</button>:<>
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">پیش‌نویس افزودن چند درس</strong><button type="button" disabled={saving} className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>setBatch(null)}>انصراف از انتخاب چندتایی</button></div>
          {!batchPreview?<p role="status" className="text-xs">فهرست چارت یا سبد تغییر کرده؛ این پیش‌نویس قابل ثبت نیست. انصراف بده و دوباره انتخاب کن.</p>:<>
            <p className="text-xs leading-7" role="status">{fa(batchPreview.additions.length)} درس جدید · مجموع پیشنهادی پس از ثبت: {batchPreview.credits.units===null?'نامشخص':fa(batchPreview.credits.units)+' واحد'}. هیچ درس قبلی حذف نمی‌شود.</p>
            {batchPreview.additions.length>0&&<ul className="text-xs leading-7 list-disc ps-5">{batchPreview.additions.map(id=><li key={id}>{byId.get(id)?.name}</li>)}</ul>}
            <button type="button" disabled={batchBlocked||!batchPreview.additions.length} className="dc-primary-action min-h-11 px-3 text-xs" onClick={async()=>{if(batchBlocked||!batchPreview.additions.length)return;if(await mutate(batchPreview.ids))setBatch(null);}}>تأیید افزودن درس‌های منتخب</button>
          </>}
        </>}
      </section>}
      {courseFirst&&currentCatalog?.courses&&<nav className="vh-wishlist-jump" aria-label="مرور فهرست درس‌ها و سبد">
        <button type="button" className="dc-secondary-action" onClick={()=>jumpTo(discoveryHeading.current)}>مرور درس‌های چارت</button>
        <button type="button" className="dc-secondary-action" onClick={()=>jumpTo(savedHeading.current)}>مرور سبد · {fa(wishlistCourseIds.length)} درس</button>
      </nav>}
      <div className={"grid min-w-0 gap-4 lg:grid-cols-2"+(courseFirst?" vh-wishlist-columns":"")}>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 ref={discoveryHeading} tabIndex={-1} className="text-sm font-bold vh-wishlist-heading">درس‌های قابل افزودن به سبد</h4>
            {currentCatalog?.courses&&<button type="button" disabled={saving||locked} onClick={retryCatalog}
              className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs font-bold hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-45 dark:border-slate-700 dark:hover:bg-slate-800">به‌روزرسانی فهرست چارت</button>}
          </div>
          <label className="mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:ring-2 focus-within:ring-emerald-600 dark:border-slate-700">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
            <input type="search" name="wishlist-search" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} aria-label="جست‌وجوی درس برای سبد"
              placeholder="جست‌وجوی نام یا کد درس" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          {courseFirst&&currentCatalog?.courses&&<>
            <label className="vh-wishlist-sort">
              <span>ترتیب نمایش درس‌ها</span>
              <select name="wishlist-sort" aria-label="ترتیب نمایش درس‌ها" value={activeSort} disabled={analysisRefreshing} onChange={event=>setSort(event.currentTarget.value as CourseDiscoverySort)}>
                <option value="priority">اولویت پیشنهادها</option><option value="semester">ترم پیشنهادی چارت</option><option value="name">نام درس</option>
              </select>
            </label>
            <div role="group" aria-label="فیلتر درس‌های پیشنهادی" className="mb-2 flex flex-wrap gap-1.5">
              {discoveryFilters.map(item=><button type="button" key={item.id} aria-pressed={activeFilter===item.id}
                disabled={analysisRefreshing&&item.id!=='all'} onClick={()=>setFilter(item.id)}
                className={'min-h-11 rounded-xl border px-2.5 text-xs font-bold focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-45 '+(activeFilter===item.id?'border-emerald-700 bg-emerald-700 text-white':'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800')}>
                {item.label}{!analysisRefreshing&&<span className="ms-1 tabular-nums">({fa(counts[item.id])})</span>}
              </button>)}
            </div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <p role="status" data-discovery-count>{analysisRefreshing?'در حال بررسی مجدد گروه‌ها…':fa(available.length)+' درس در نتیجهٔ فعلی'}</p>
              {(search||filter!=='all'||sort!=='priority')&&<button type="button" onClick={()=>{setSearch('');setFilter('all');setSort('priority');}} className="min-h-11 rounded-lg px-2 font-bold underline focus-visible:ring-2 focus-visible:ring-emerald-600">پاک‌کردن فیلتر درس‌ها</button>}
            </div>
          </>}
          <div className="vh-wishlist-list max-h-[28rem] space-y-2 overflow-y-auto" role="region" aria-label="نتایج جست‌وجوی درس" tabIndex={0}>
            {available.map(({course:c,recommendation:rec,groups,availability}) => {
              const selectable=availability==='selectable';
              const reason=groups.find(g=>g.primaryReason)?.primaryReason;
              return <div key={c.id} data-discovery-course={c.id} data-discovery-availability={analysisRefreshing?'checking':availability} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className={courseFirst?"vh-wishlist-course-name text-sm font-bold":"truncate text-sm font-bold"} title={c.name}>{c.name}</div>
                  <div className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
                    {c.units.toLocaleString('fa-IR')} واحد · <bdi dir="ltr" translate="no">{c.code}</bdi>
                    {!analysisRefreshing&&rec ? ' · اهمیت پیشنهادی: ' + ({ HIGH: 'زیاد', MEDIUM: 'متوسط', LOW: 'کم' }[rec.priority] || 'نامشخص') : ''}
                    {!analysisRefreshing&&availability==='not-offered' ? ' · گروهی در گزارش فعلی یافت نشد' : ''}
                  </div>
                  {courseFirst&&<div className="text-[11px] leading-5"><p className={selectable?'text-emerald-700 dark:text-emerald-300':'text-amber-800 dark:text-amber-200'}>{analysisRefreshing?'وضعیت گروه در حال بررسی است':selectable?'گروه قابل انتخاب در گزارش فعلی دارد':groups.length?'هیچ گروه قابل انتخاب تأیید نشده'+(reason?'؛ '+reason:''):'وضعیت اخذ نامشخص؛ گروهی در گزارش فعلی یافت نشد'}</p>{!analysisRefreshing&&rec?.reasons?.length>0&&<p className="text-slate-600 dark:text-slate-300">{rec.reasons.slice(0,2).join(' · ')}</p>}</div>}
                </div>
                {batch?<label className="flex min-h-11 min-w-11 items-center justify-center"><input type="checkbox" aria-label={'انتخاب چندتایی '+c.name} checked={batch.ids.includes(c.id)} disabled={batchBlocked||!batchPreview} onChange={()=>toggleBatch(c.id)}/></label>:<button type="button" disabled={editsDisabled} onClick={() => void mutate([...wishlistCourseIds, c.id])}
                  aria-label={'افزودن ' + c.name + ' به سبد'}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" /></button>}
              </div>;
            })}
            {currentCatalog?.courses && !available.length && <p data-discovery-empty={search||activeFilter!=='all'?'filtered':'catalog'} role="status" className="p-4 text-xs text-slate-500 dark:text-slate-400">{search||activeFilter!=='all'?'درسی با جست‌وجو و فیلتر فعلی پیدا نشد. فیلترها را پاک کن.':'همهٔ درس‌های موجود به سبد افزوده شده‌اند یا چارت درس دیگری ندارد.'}</p>}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3 dark:border-emerald-950 dark:bg-slate-900">
          <h4 ref={savedHeading} tabIndex={-1} className="mb-3 text-sm font-bold vh-wishlist-heading">{courseFirst ? 'درس‌های انتخاب‌شده' : 'ترتیب علاقه‌مندی‌ها'}</h4>
          {courseFirst && <p className="mb-3 text-[11px] leading-6 text-slate-600 dark:text-slate-300">ترتیب نهایی را در صف مرحلهٔ بعد می‌چینی؛ اینجا فقط درس‌ها را اضافه یا حذف کن.</p>}
          <div className="vh-wishlist-list max-h-[28rem] space-y-2 overflow-y-auto" role="region" aria-label="سبد ذخیره‌شده" tabIndex={0}>
            {selected.map((c, index) => (
              <div key={c.id} data-saved-wishlist-course={c.id} className="flex min-w-0 items-center gap-2 rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-950/30">
                <span className="w-5 shrink-0 text-xs font-bold text-emerald-800 dark:text-emerald-300">{(index + 1).toLocaleString('fa-IR')}</span>
                <div className="min-w-0 flex-1">
                  <div className={courseFirst?"vh-wishlist-course-name text-sm font-bold":"truncate text-sm font-bold"} title={c.name}>{c.name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{c.units.toLocaleString('fa-IR')} واحد</div>
                  {courseFirst&&<p className="text-xs leading-6" data-saved-availability={analysisRefreshing?'checking':savedById.get(c.id)?.availability}>{analysisRefreshing?'در حال بررسی':savedById.get(c.id)?.availability==='selectable'?'دارای گروه مجاز در گزارش':savedById.get(c.id)?.availability==='unconfirmed'?'نیازمند بررسی گروه':'بدون گروه در گزارش فعلی'}</p>}
                </div>
                {!courseFirst && <>
                <button type="button" disabled={editsDisabled || index === 0} aria-label={'بالابردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index-1], ids[index]] = [ids[index], ids[index-1]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp size={17} /></button>
                <button type="button" disabled={editsDisabled || index === selected.length - 1} aria-label={'پایین‌بردن اولویت ' + c.name}
                  onClick={() => { const ids = [...wishlistCourseIds]; [ids[index], ids[index+1]] = [ids[index+1], ids[index]]; void mutate(ids); }}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown size={17} /></button>
                </>}
                <button type="button" disabled={editsDisabled||Boolean(batch)} aria-label={'حذف ' + c.name + ' از سبد'}
                  onClick={() => void mutate(wishlistCourseIds.filter(id => id !== c.id))}
                  className="grid min-h-11 min-w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"><Trash2 size={17} /></button>
              </div>
            ))}
            {currentCatalog?.courses && !wishlistCourseIds.length && <p className="p-4 text-xs leading-7 text-slate-500">هنوز درسی اضافه نکرده‌ای. از فهرست کناری شروع کن؛ این کار هیچ درسی را در معیار ثبت نمی‌کند.</p>}
          </div>
        </div>
      </div>
    </section>
  );
};
