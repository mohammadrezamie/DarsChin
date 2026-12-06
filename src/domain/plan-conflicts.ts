import * as jalaali from 'jalaali-js';
import type { CourseOffering } from '../types';

export type ScheduleOffering = Pick<CourseOffering, 'id' | 'courseId' | 'dayOfWeek' | 'startTime' | 'endTime' | 'examDate'>;

export interface PlanConflict {
  kind: 'CLASS' | 'EXAM';
  offeringIds: [string, string];
  /** Students see class/exam names through their own authorised plan, never another account. */
  description: string;
}

const toLatin = (value: string): string => value
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

export const CLASS_WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'] as const;

const weekdayKey = (value: string) => value
  .replace(/\u200c|\s+/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک');
const weekdaysByKey = new Map(CLASS_WEEKDAYS.map(day => [weekdayKey(day), day]));

/** Map accepted Persian and Arabic letter/spacing variants without guessing unknown days. */
export function normalizedClassDay(value?: string | null) {
  return weekdaysByKey.get(weekdayKey(value ?? ''));
}

export function clockMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(toLatin(value.trim()));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? 60 * hour + minute : null;
}

/** Missing or unverified timetables are NOT silently treated as confirmed overlaps. */
function scheduledSession(offering: ScheduleOffering) {
  const day = normalizedClassDay(offering.dayOfWeek);
  const start = clockMinutes(offering.startTime || '');
  const end = clockMinutes(offering.endTime || '');
  return day && start !== null && end !== null && end > start
    ? { day, start, end } : null;
}

/** Normalize the announced date text while retaining its source calendar for display. */
export function normalizedExamDay(raw?: string | null): string | null {
  const text = toLatin((raw || '').trim());
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?=$|[\s–،,]|-(?=\s|\d{1,2}:|$)|T\d)/.exec(text);
  if (!match) return null;
  const [, year, month, day] = match;
  if (Number(year) === 0 || Number(month) < 1 || Number(month) > 12 ||
      Number(day) < 1 || Number(day) > 31) return null;
  return year + '/' + month.padStart(2, '0') + '/' + day.padStart(2, '0');
}

/** Validate an announced calendar date and return its comparable Gregorian day. */
export function normalizedExamDate(raw?: string | null): { day: string; gregorianDay: string } | null {
  const day = normalizedExamDay(raw);
  if (!day) return null;
  const [year, month, date] = day.split('/').map(Number);
  const pad = (value: number) => value.toString().padStart(2, '0');
  if (year >= 1300 && year < 1500) {
    if (!jalaali.isValidJalaaliDate(year, month, date)) return null;
    const { gy, gm, gd } = jalaali.toGregorian(year, month, date);
    return { day, gregorianDay: `${gy}${pad(gm)}${pad(gd)}` };
  }
  if (year >= 1900 && year < 2200) {
    const normalized = new Date(Date.UTC(year, month - 1, date));
    if (normalized.getUTCMonth() + 1 !== month || normalized.getUTCDate() !== date) return null;
    return { day, gregorianDay: `${year}${pad(month)}${pad(date)}` };
  }
  return null;
}

/** Read the announced local exam start without guessing a clock when none is comparable. */
export function normalizedExamStart(raw?: string | null): { date: string; minute: number } | null {
  const text = toLatin((raw || '').trim()).replace(/\s+/g, ' ');
  const hasLocalTimestampSeparator = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}T/.test(text);
  // Only a local, minute-precision start is comparable to timetable clock text.
  // Do not guess the local meaning of an offset or round nonzero seconds down.
  const hasSpaceTimestampSeparator = /^\d{4}[/-]\d{1,2}[/-]\d{1,2} \d{1,2}:/.test(text);
  let time: string | undefined;
  if (hasLocalTimestampSeparator) {
    time = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}T(\d{2}:\d{2})(?::00)?$/.exec(text)?.[1];
  } else if (hasSpaceTimestampSeparator) {
    // An attached signed suffix could be a UTC offset, not a local end time.
    // Do not skip an imprecise start and accidentally promote a later clock.
    const local = /^\d{4}[/-]\d{1,2}[/-]\d{1,2} (\d{1,2}:\d{2})(?::00)?(?:(?: - | ?– ?)(\d{1,2}:\d{2}))?$/.exec(text);
    if (local && (!local[2] || clockMinutes(local[2]) !== null)) time = local[1];
  } else {
    time = /(?:^|[\s\-–،])(\d{1,2}:\d{2})(?=$|[\s\-–،])/.exec(text)?.[1];
  }
  const minute = time ? clockMinutes(time) : null;
  const date = minute === null ? null : normalizedExamDate(text)?.gregorianDay;
  return date && minute !== null ? { date, minute } : null;
}

/**
 * All selected offerings are checked together, not merely the newly added one.
 * A whole-plan PUT and an individual group swap must obey the same invariant.
 */
export function detectPlanConflicts(offerings: ScheduleOffering[]): PlanConflict[] {
  const conflicts: PlanConflict[] = [];
  const scheduled = offerings.map(offering => ({
    offering, session: scheduledSession(offering), exam: normalizedExamStart(offering.examDate),
  }));
  for (let first = 0; first < scheduled.length; first++) {
    for (let second = first + 1; second < scheduled.length; second++) {
      const { offering: a, session: aSession, exam: aExam } = scheduled[first];
      const { offering: b, session: bSession, exam: bExam } = scheduled[second];
      if (a.courseId === b.courseId) continue; // duplicate sections are validated separately
      if (aSession && bSession && aSession.day === bSession.day &&
          aSession.start < bSession.end && bSession.start < aSession.end) {
        conflicts.push({
          kind: 'CLASS', offeringIds: [a.id, b.id],
          description: 'دو کلاس انتخاب‌شده در یک روز و ساعت هم‌پوشانی دارند.',
        });
      }
      if (aExam && bExam && aExam.date === bExam.date &&
          aExam.minute === bExam.minute) {
        conflicts.push({
          kind: 'EXAM', offeringIds: [a.id, b.id],
          description: 'دو امتحان انتخاب‌شده در یک تاریخ و ساعت یکسان شروع می‌شوند.',
        });
      }
    }
  }
  return conflicts;
}
