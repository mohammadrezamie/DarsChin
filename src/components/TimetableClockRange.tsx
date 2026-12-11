import React from 'react';
import { clockMinutes, normalizedClassDay } from '../domain/plan-conflicts';

const machineClock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function publishedClassSlot(day?: string | null, start?: string | null, end?: string | null) {
  const knownDay = normalizedClassDay(day);
  const from = clockMinutes(start ?? '');
  const to = clockMinutes(end ?? '');
  const hasInterval = from !== null && to !== null && from < to;
  const timeIssue = !hasInterval
    ? start?.trim() && end?.trim() ? 'بازهٔ ساعت معتبر نیست' : 'ساعت کلاس کامل نیست'
    : null;
  return { knownDay, hasInterval, timeIssue };
}

export function TimetableClockRange({ start, end, className, stacked = false }: {
  start?: string | null;
  end?: string | null;
  className?: string;
  stacked?: boolean;
}) {
  const from = clockMinutes(start ?? '');
  const to = clockMinutes(end ?? '');
  if (from === null || to === null || from >= to) return null;
  const first = <time dateTime={machineClock(from)}>{start?.trim()}</time>;
  const last = <time dateTime={machineClock(to)}>{end?.trim()}</time>;
  if (stacked) return <div dir="ltr" className={className}>{first}
    <span className="h-px w-6 bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
    {last}
  </div>;
  return <bdi dir="ltr" className={className}>{first}–{last}</bdi>;
}
