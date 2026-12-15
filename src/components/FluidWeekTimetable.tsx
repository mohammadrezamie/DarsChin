import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CompactMobileTimetable } from './CompactMobileTimetable';
import { publishedClassSlot, TimetableClockRange } from './TimetableClockRange';
import { CLASS_BLOCK_LABEL_HEIGHT, timetableBlock } from './timetable-block';
import { Clock3, AlertTriangle,CalendarDays,List } from 'lucide-react';
import {vahedchiProduct} from '../brand/vahedchi-preview';
import {WEEK_DISPLAY_START,WEEK_DISPLAY_END,weekCourseTone} from '../brand/weekly-overview-model';
import {VahedchiWeekOverview} from './VahedchiWeekOverview';
import { CLASS_WEEKDAYS, clockMinutes, normalizedClassDay } from '../domain/plan-conflicts';

/** Time is continuous, not partitioned into guessed two-hour class periods. */
export const CLASS_START_MINUTE = WEEK_DISPLAY_START;
export const CLASS_END_MINUTE = WEEK_DISPLAY_END;
export const HOUR_HEIGHT = 56;
export const CLASS_DAYS = CLASS_WEEKDAYS;
const MIN_INLINE_REMOVE_HEIGHT = 86;

export interface TimedClass {
  id: string;
  title: string;
  day?: string | null;
  start?: string | null;
  end?: string | null;
  subtitle?: string;
  conflict?: boolean;
}
export interface PlacedClass extends TimedClass {
  top: number;
  height: number;
  lane: number;
  lanes: number;
}

export const normalizeClassDay = normalizedClassDay;

export function parseClassMinutes(value?: string | null): number | null {
  return clockMinutes(value ?? '');
}

function offGridClassDetails(item: TimedClass) {
  const { knownDay: day, hasInterval, timeIssue } = publishedClassSlot(item.day, item.start, item.end);
  const reason = timeIssue ?? (!day ? 'روز کلاس تأیید نشده' : 'خارج از ساعت نمایش جدول');
  return { day, hasInterval, reason };
}

export function isClassPlottable(item: TimedClass): boolean {
  const start = parseClassMinutes(item.start);
  const end = parseClassMinutes(item.end);
  return !!normalizeClassDay(item.day) && start !== null && end !== null &&
    start < end && start >= CLASS_START_MINUTE && end <= CLASS_END_MINUTE;
}

/** Assign side-by-side lanes only to simultaneous classes; every block retains its exact minute position. */
export function placeTimedClasses(items: TimedClass[]): PlacedClass[] {
  const rows = items.filter(isClassPlottable)
    .map(item => ({
      ...item,
      startMinute: parseClassMinutes(item.start)!,
      endMinute: parseClassMinutes(item.end)!,
    }))
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
  const result: PlacedClass[] = [];
  for (const day of CLASS_DAYS) {
    const daily = rows.filter(item => normalizeClassDay(item.day) === day);
    let group: typeof daily = [];
    const flush = () => {
      if (!group.length) return;
      const laneEnds: number[] = [];
      const assignments = group.map(item => {
        let lane = laneEnds.findIndex(end => end <= item.startMinute);
        if (lane === -1) { lane = laneEnds.length; laneEnds.push(item.endMinute); }
        else laneEnds[lane] = item.endMinute;
        return { item, lane };
      });
      for (const { item, lane } of assignments) {
        result.push({
          ...item,
          top: (item.startMinute - CLASS_START_MINUTE) / 60 * HOUR_HEIGHT,
          height: (item.endMinute - item.startMinute) / 60 * HOUR_HEIGHT,
          lane,
          lanes: laneEnds.length,
        });
      }
      group = [];
    };
    let groupMaxEnd = -1;
    for (const item of daily) {
      if (group.length && item.startMinute >= groupMaxEnd) { flush(); groupMaxEnd = -1; }
      group.push(item);
      groupMaxEnd = Math.max(groupMaxEnd, item.endMinute);
    }
    flush();
  }
  return result;
}

export const FluidWeekTimetable: React.FC<{
  entries: TimedClass[];
  onRemove?: (id: string) => void;
  removeDisabled?: boolean;
}> = ({ entries, onRemove, removeDisabled = false }) => {
  const offGridId = useId();
  const [desktopView,setDesktopView]=useState<'week'|'day'>('week');
  const showDay=vahedchiProduct&&desktopView==='day';
  const timetable = useRef<HTMLDivElement>(null);
  const mobileGrid = useRef<HTMLDivElement>(null);
  const desktopGrid = useRef<HTMLDivElement>(null);
  const focusedRemoval = useRef<string | null>(null);
  useEffect(() => {
    const id = focusedRemoval.current;
    if (id === null || entries.some(item => item.id === id)) return;
    focusedRemoval.current = null;
    // Wait for a confirmed removal; never move focus from another control.
    if (document.activeElement !== document.body) return;
    const mobileTab = mobileGrid.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    const target = desktopGrid.current?.getClientRects().length ? desktopGrid.current : mobileTab;
    if (target?.getClientRects().length) target.focus({ preventScroll: true });
  }, [entries]);

  const removeOffering = (id: string) => {
    if (removeDisabled) return;
    const active = document.activeElement;
    focusedRemoval.current = active instanceof HTMLButtonElement && timetable.current?.contains(active) ? id : null;
    onRemove?.(id);
  };
  const cancelFocusRestore = (event: React.FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget) focusedRemoval.current = null;
  };

  const placed = useMemo(() => placeTimedClasses(entries), [entries]);
  const compactBlocks = placed.filter(item => item.height <= (onRemove ? MIN_INLINE_REMOVE_HEIGHT : CLASS_BLOCK_LABEL_HEIGHT));
  const unscheduled = entries.filter(item => !isClassPlottable(item));
  const agendaDays = CLASS_DAYS.map(day => ({
    day,
    entries: placed.filter(item => normalizeClassDay(item.day) === day),
  }));
  const canvasHeight = (CLASS_END_MINUTE - CLASS_START_MINUTE) / 60 * HOUR_HEIGHT;
  return (
    <div ref={timetable} dir="rtl" className={"space-y-4"+(vahedchiProduct?" vh-week-workspace":"")} data-week-view={vahedchiProduct?desktopView:undefined} onBlurCapture={cancelFocusRestore}>
      {vahedchiProduct&&<><VahedchiWeekOverview entries={entries}/><div className="vh-week-view-switch hidden md:flex print:hidden" role="group" aria-label="شیوه نمایش برنامه هفتگی"><button type="button" aria-pressed={!showDay} onClick={()=>setDesktopView('week')}><CalendarDays size={18} aria-hidden="true"/> نمای هفتگی</button><button type="button" aria-pressed={showDay} onClick={()=>setDesktopView('day')}><List size={18} aria-hidden="true"/> نمای روزانه</button></div></>}
      <div className="print:hidden flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-6 text-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
        <Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        بازهٔ نمایش: ۰۷:۰۰ تا ۲۰:۰۰. جای هر کلاس دقیقاً بر اساس ساعت شروع و پایان واقعی تعیین می‌شود؛ کلاس‌های بی‌زمان یا خارج از این محدوده پایین جدول می‌آیند.
      </div>
      {/* A compact, keyboard-accessible agenda is the default on mobile. */}
      <div ref={mobileGrid} className={showDay?"vh-week-agenda print:hidden":"vh-week-agenda md:hidden print:hidden"}>
        <CompactMobileTimetable desktop={showDay} days={agendaDays} canvasHeight={canvasHeight} hourHeight={HOUR_HEIGHT} onRemove={onRemove ? removeOffering : undefined} removeDisabled={removeDisabled} />
      </div>

      {compactBlocks.length > 0 && (
        <details className="hidden rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 md:block print:hidden vh-week-short">
          <summary className="cursor-pointer rounded text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            {onRemove ? 'حذف کلاس‌های کوتاه از برنامه' : 'جزئیات کلاس‌های کوتاه'}
          </summary>
          <ul className="mt-2 grid gap-2 lg:grid-cols-2">
            {compactBlocks.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
                <div className="min-w-0">
                  <strong className="block">{item.title}</strong>
                  <span>{normalizeClassDay(item.day)} · <TimetableClockRange start={item.start} end={item.end} />{item.subtitle && ` · ${item.subtitle}`}</span>
                </div>
                {onRemove && <button type="button" disabled={removeDisabled} onClick={() => removeOffering(item.id)}
                  className="shrink-0 rounded-lg border border-rose-200 px-3 py-2 font-bold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-rose-300"
                  aria-label={`حذف ${item.title} از برنامه`}>حذف</button>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Desktop: all seven days on a continuous exact-minute ruler. */}
      <div className="vh-week-grid hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 md:block print:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
        ref={desktopGrid} role="region" tabIndex={0} aria-label="برنامهٔ پیوستهٔ هفتگی از ساعت ۷ تا ۲۰">
        <div className="vh-week-grid-inner flex min-w-[1120px] gap-1.5">
          <div className="vh-week-ruler w-[72px] shrink-0 bg-slate-50/60 dark:bg-slate-800/20">
            <div className="flex h-12 items-center justify-start border-b border-slate-200 pr-2 text-xs font-bold dark:border-slate-700">ساعت</div>
            <div className="relative" style={{ height: canvasHeight }}>
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} dir="ltr" className="absolute right-1 -translate-y-1/2 text-right font-mono text-[11px] text-slate-600 dark:text-slate-300"
                  style={{ top: i * HOUR_HEIGHT }}>
                  {String(i + 7).padStart(2, '0')}:00
                </span>
              ))}
            </div>
          </div>
          {CLASS_DAYS.map(day => (
            <section key={day} aria-label={day} className="vh-week-column min-w-0 flex-1 rounded-xl bg-slate-50/35 dark:bg-slate-800/10">
              <div className="vh-week-column-heading flex h-12 items-center justify-start bg-slate-50/70 pr-2 text-xs font-black dark:bg-slate-800/25">{day}{vahedchiProduct&&<small>{placed.filter(item=>normalizeClassDay(item.day)===day).length.toLocaleString('fa-IR')} کلاس</small>}</div>
              <div className="relative" style={{ height: canvasHeight }}>
                {placed.filter(item => normalizeClassDay(item.day) === day).map(item => {
                  const block = timetableBlock(item);
                  return (
                    <div key={item.id} data-timetable-block={item.id} data-course-tone={vahedchiProduct?weekCourseTone(item.title):undefined} data-class-conflict={vahedchiProduct?!!item.conflict:undefined}
                      title={`${item.title} — ${item.start} تا ${item.end}`}
                      className={`absolute box-border overflow-hidden rounded-lg text-right text-[11px] ${block.className} ${item.conflict
                        ? 'border-rose-400 bg-rose-100 text-rose-950 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-100'
                        : 'border-blue-300 bg-blue-100 text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100'}`}
                      style={{
                        top: block.top,
                        height: block.height,
                        right: `calc(${item.lane / item.lanes * 100}% + 2px)`,
                        width: `calc(${100 / item.lanes}% - 4px)`,
                      }}>
                      <div className="truncate font-extrabold">{vahedchiProduct&&item.conflict&&<><AlertTriangle size={12} className="inline-block" aria-hidden="true"/><span className="sr-only">دارای تداخل کلاسی: </span></>}{item.title}</div>
                      <TimetableClockRange start={item.start} end={item.end} className={item.height > CLASS_BLOCK_LABEL_HEIGHT ? "mt-0.5 block text-right font-mono text-[10px]" : "sr-only"} />
                      {item.height > 60 && item.subtitle && <div className="mt-0.5 truncate text-[10px] opacity-80">{item.subtitle}</div>}
                      {onRemove && item.height > MIN_INLINE_REMOVE_HEIGHT && <button type="button" disabled={removeDisabled} onClick={() => removeOffering(item.id)}
                        className="mt-1 rounded bg-white/70 px-2 py-0.5 text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800"
                        aria-label={`حذف ${item.title} از برنامه`}>حذف</button>}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
      {placed.length > 0 && (
        <section aria-label="برنامهٔ هفتگی چاپی" className="hidden print:block print:text-black">
          {agendaDays.filter(day => day.entries.length > 0).map(({ day, entries }) => (
            <div key={day} className="mb-3 break-inside-avoid">
              <h4 className="border-b border-slate-400 pb-1 text-sm font-bold">{day}</h4>
              <ul className="divide-y divide-slate-300 text-xs">
                {entries.map(item => (
                  <li key={item.id} className="flex flex-wrap gap-x-3 gap-y-1 py-1.5">
                    <TimetableClockRange start={item.start} end={item.end} className="font-mono" />
                    <strong>{item.title}</strong>
                    {item.subtitle && <span>{item.subtitle}</span>}
                    {item.conflict && <span>دارای تداخل کلاسی</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {unscheduled.length > 0 && (
        <section aria-label="کلاس‌های بدون زمان یا خارج از محدوده" className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900 dark:bg-amber-950/20">
          <h3 className="flex items-center gap-2 text-sm font-black text-amber-900 dark:text-amber-200">
            <AlertTriangle aria-hidden="true" className="h-4 w-4" /> کلاس‌های با زمان نامشخص یا خارج از بازه ۷ تا ۲۰
          </h3>
          <p className="mt-1 text-xs leading-6 text-amber-800 dark:text-amber-300">این کلاس‌ها حذف نشده‌اند؛ ساعت معتبر یا خارج از بازه را باید جداگانه بررسی کنی.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 print:grid-cols-1">
            {unscheduled.map((item, index) => {
              const { day, hasInterval, reason } = offGridClassDetails(item);
              return (
                <li key={item.id} className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3 text-xs dark:border-amber-900 dark:bg-slate-900 print:break-inside-avoid">
                  <div className="min-w-0">
                    <strong className="block [overflow-wrap:anywhere] text-slate-900 dark:text-white">{item.title}</strong>
                    <span id={`${offGridId}-class-${index}`} className="[overflow-wrap:anywhere] text-slate-600 dark:text-slate-300">
                      {day || 'روز نامشخص'}{hasInterval && <> · <TimetableClockRange start={item.start} end={item.end} /></>}
                      {item.subtitle && ` · ${item.subtitle}`} · {reason}
                    </span>
                    {item.conflict && (
                      <span className="mt-1 flex items-center gap-1 font-semibold text-rose-800 dark:text-rose-200">
                        <AlertTriangle aria-hidden="true" className="h-3 w-3 shrink-0" /> دارای تداخل کلاسی
                      </span>
                    )}
                  </div>
                  {onRemove && <button type="button" disabled={removeDisabled} onClick={() => removeOffering(item.id)}
                    aria-label={`حذف ${item.title} از برنامه`} aria-describedby={`${offGridId}-class-${index}`}
                    className="min-h-11 shrink-0 rounded-lg border border-rose-200 px-3 py-2 font-bold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-rose-300 print:hidden">حذف</button>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
