import React from 'react';
import { validDemandWindow } from '../domain/course-demand';
import type { DemandSurvey } from '../types';

const localTime = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric', month: 'long', day: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
});

function windowTime(value: string) {
  const instant = new Date(value);
  return <time dateTime={instant.toISOString()}>{localTime.format(instant)}</time>;
}

export function DemandResponseWindow({ startsAt, endsAt }: Pick<DemandSurvey, 'startsAt' | 'endsAt'>) {
  return (
    <dl aria-label="زمان‌بندی پاسخ‌دهی"
      className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs leading-6 dark:bg-slate-800">
      {validDemandWindow(startsAt, endsAt) ? <>
        {startsAt && <div><dt className="inline font-bold">شروع پاسخ‌دهی:</dt>{' '}<dd className="inline">{windowTime(startsAt)}</dd></div>}
        <div><dt className="inline font-bold">پایان پاسخ‌دهی:</dt>{' '}<dd className="inline">{endsAt
          ? windowTime(endsAt) : 'زمان پایان مشخصی ثبت نشده است.'}</dd></div>
      </> : <div><dt className="inline font-bold">بازه پاسخ‌دهی:</dt>{' '}<dd className="inline">زمان ثبت‌شده معتبر نیست.</dd></div>}
    </dl>
  );
}
