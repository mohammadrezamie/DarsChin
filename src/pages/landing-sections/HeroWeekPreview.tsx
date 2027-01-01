import React from 'react';
import { AlertTriangle, CalendarDays } from 'lucide-react';

export type WeekPreviewOffering = {
  id: string;
  name: string;
  units: number;
  day: string;
  time: string;
  start: string;
  end: string;
  tone: 'blue' | 'violet' | 'aqua' | 'amber';
};

// Only the synthetic landing fixture uses this presentation.
const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const number = new Intl.NumberFormat('fa-IR');
export function groupPreviewDays(offerings: readonly WeekPreviewOffering[]) {
  return days.flatMap(day => {
    const classes = offerings.filter(offering => offering.day === day)
      .sort((a,b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.id.localeCompare(b.id));
    return classes.length ? [{day, classes}] : [];
  });
}

export function previewTimeSpan(start: string, end: string) {
  const minutes = (clock: string) => {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock)) return NaN;
    const [hour, minute] = clock.split(':').map(Number);
    return hour * 60 + minute;
  };
  const first = minutes(start), last = minutes(end);
  const windowStart = 8 * 60, windowEnd = 15 * 60;
  if (!Number.isFinite(first) || !Number.isFinite(last) || first < windowStart || last > windowEnd || last <= first) return null;
  return {offset: (first-windowStart)/(windowEnd-windowStart)*100, width:(last-first)/(windowEnd-windowStart)*100};
}

export const HeroWeekPreview: React.FC<{
  offerings: readonly WeekPreviewOffering[];
  conflictingIds: ReadonlySet<string>;
}> = ({offerings, conflictingIds}) => {
  const grouped = groupPreviewDays(offerings);
  return (
    <section aria-label="برنامه انتخابی نمونه" className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:p-4 dark:border-slate-700 dark:bg-slate-950/60">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white"><CalendarDays aria-hidden="true" className="h-4 w-4 text-teal-700 dark:text-teal-400" /> برنامه انتخابی نمونه</h2>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{number.format(grouped.length)} روز حضور</span>
      </div>
      {grouped.length ? <>
        <div aria-hidden="true" dir="ltr" className="relative mx-2.5 mb-2 h-6 border-b border-slate-200 text-[10px] font-bold tabular-nums text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <span className="absolute left-0">۰۸:۰۰</span>
          <span className="absolute -translate-x-1/2" style={{left:200/7+'%'}}>۱۰:۰۰</span>
          <span className="absolute -translate-x-1/2" style={{left:400/7+'%'}}>۱۲:۰۰</span>
          <span className="absolute right-0">۱۵:۰۰</span>
        </div>
        <div className="space-y-3">
          {grouped.map(({day,classes}) => <section key={day} aria-label={day} className="min-w-0 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="mb-2 text-xs font-black text-slate-700 dark:text-slate-200">{day}</h3>
            <ul className="space-y-2.5">
              {classes.map(offering => {
                const span = previewTimeSpan(offering.start, offering.end);
                const conflict = conflictingIds.has(offering.id);
                return <li key={offering.id} data-preview-course={offering.id} data-conflict={conflict} data-tone={offering.tone} className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{offering.name}</span>
                    <span className="text-[11px] tabular-nums text-slate-600 dark:text-slate-300">{offering.time}</span>
                  </div>
                  {span && <div aria-hidden="true" dir="ltr" className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="absolute inset-y-0 rounded-full bg-[var(--dc-tone-ink)]" style={{left:span.offset+'%',width:span.width+'%'}} />
                  </div>}
                  {conflict && <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300"><AlertTriangle aria-hidden="true" className="h-3 w-3" /> تداخل زمانی</span>}
                </li>;
              })}
            </ul>
          </section>)}
        </div>
      </> : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs leading-6 text-slate-600 dark:border-slate-700 dark:text-slate-300">هنوز درسی انتخاب نکرده‌ای؛ یک گزینه را اضافه کن تا برنامه نمایش داده شود.</p>}
    </section>
  );
};
