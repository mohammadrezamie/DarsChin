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

function containsMultipleDateTokens(text: string): boolean {
  const tokens = text.matchAll(/(?<!\d)\d{4}[/-]\d{1,2}[/-]\d{1,2}(?!\d)/g);
  return !tokens.next().done && !tokens.next().done;
}

/** Multiple dates in one source cell require human review, even if a candidate is malformed. */
export function hasMultipleAnnouncedExamDates(raw?: string | null): boolean {
  return containsMultipleDateTokens(toLatin(raw ?? ''));
}

/** Normalize one announced date while retaining its source calendar for display. */
export function normalizedExamDay(raw?: string | null): string | null {
  const text = toLatin((raw || '').trim());
  const match = /^(\d{4})([/-])(\d{1,2})\2(\d{1,2})(?=$|[\s–،,]|-(?=\s|\d{1,2}:|$)|T\d)/.exec(text);
  if (!match || containsMultipleDateTokens(text)) return null;
  const [, year, , month, day] = match;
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

/** Read only announced local exam clocks; do not infer a missing end. */
export function normalizedExamWindow(raw?: string | null): { date: string; minute: number; end: number | null } | null {
  const text = toLatin((raw || '').trim()).replace(/\s+/g, ' ');
  // Read the start immediately after the date. Never scan forward: if the
  // start is ambiguous, a later clock may be an end time or a UTC offset.
  const iso = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}T(\d{2}:\d{2})(?::00)?$/.exec(text);
  const local = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}(?: | ?[-–،,] ?)(\d{1,2}:\d{2})(?::00)?(?:(?: - | ?– ?)(\d{1,2}:\d{2}))?$/.exec(text);
  // A hyphen followed by a clock is a range only when separated by spaces.
  const time = iso?.[1] ?? local?.[1];
  const minute = time ? clockMinutes(time) : null;
  if (minute === null) return null;
  const end = local?.[2] ? clockMinutes(local[2]) : null;
  // Without an explicit end date, only a forward same-day range is verified.
  if (local?.[2] && (end === null || end <= minute)) return null;
  const date = normalizedExamDate(text)?.gregorianDay;
  return date ? { date, minute, end } : null;
}

type ExamWindow = NonNullable<ReturnType<typeof normalizedExamWindow>>;

function sameDayExamRelation(left: ExamWindow, right: ExamWindow): 'overlap' | 'separate' | 'unverified' {
  if (left.minute === right.minute) return 'overlap';
  // A later start at the earlier end is adjacent. Only the earlier exam
  // needs an end to prove separation; an unannounced end stays unknown.
  const earlierEnd = left.minute < right.minute ? left.end : right.end;
  if (earlierEnd === null) return 'unverified';
  return Math.max(left.minute, right.minute) < earlierEnd ? 'overlap' : 'separate';
}

type AnnouncedExamRelation = ReturnType<typeof sameDayExamRelation>;

export function compareAnnouncedExams(first?: string | null, second?: string | null):
  { day: string; relation: AnnouncedExamRelation } | null {
  const date = normalizedExamDate(first);
  if (!date || date.gregorianDay !== normalizedExamDate(second)?.gregorianDay) return null;
  const left = normalizedExamWindow(first), right = normalizedExamWindow(second);
  return { day: date.day, relation: left && right ? sameDayExamRelation(left, right) : 'unverified' };
}

/** Return a display date only when two same-day exams still need a manual time check. */
export function unverifiedSameDayExam(first?: string | null, second?: string | null): string | null {
  const comparison = compareAnnouncedExams(first, second);
  return comparison?.relation === 'unverified' ? comparison.day : null;
}

/** Parse one offering once before comparing it with many alternatives. */
export function preparePlanOffering(offering: ScheduleOffering) {
  return { offering, session: scheduledSession(offering), exam: normalizedExamWindow(offering.examDate) };
}
type PreparedPlanOffering = ReturnType<typeof preparePlanOffering>;
const CLASS_CONFLICT = 1;
const EXAM_CONFLICT = 2;

function comparePreparedOfferings(a: PreparedPlanOffering, b: PreparedPlanOffering): number {
  if (a.offering.courseId === b.offering.courseId) return 0; // Repeated courses are validated separately.
  let conflict = 0;
  if (a.session && b.session && a.session.day === b.session.day &&
      a.session.start < b.session.end && b.session.start < a.session.end) conflict |= CLASS_CONFLICT;
  const left = a.exam, right = b.exam;
  if (left && right && left.date === right.date && sameDayExamRelation(left, right) === 'overlap')
    conflict |= EXAM_CONFLICT;
  return conflict;
}

export function preparedOfferingsConflict(a: PreparedPlanOffering, b: PreparedPlanOffering): boolean {
  return comparePreparedOfferings(a, b) !== 0;
}

/**
 * All selected offerings are checked together, not merely the newly added one.
 * A whole-plan PUT and an individual group swap must obey the same invariant.
 */
export function detectPlanConflicts(offerings: ScheduleOffering[]): PlanConflict[] {
  const conflicts: PlanConflict[] = [];
  const scheduled = offerings.map(preparePlanOffering);
  for (let first = 0; first < scheduled.length; first++) {
    for (let second = first + 1; second < scheduled.length; second++) {
      const a = scheduled[first], b = scheduled[second];
      const conflict = comparePreparedOfferings(a, b);
      if (conflict & CLASS_CONFLICT) {
        conflicts.push({
          kind: 'CLASS', offeringIds: [a.offering.id, b.offering.id],
          description: 'دو کلاس انتخاب‌شده در یک روز و ساعت هم‌پوشانی دارند.',
        });
      }
      if (conflict & EXAM_CONFLICT) {
        conflicts.push({
          kind: 'EXAM', offeringIds: [a.offering.id, b.offering.id],
          description: 'زمان اعلام‌شدهٔ دو امتحان انتخاب‌شده با هم تداخل دارد.',
        });
      }
    }
  }
  return conflicts;
}
