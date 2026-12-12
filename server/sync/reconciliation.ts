import crypto from 'crypto';
import type { Course, CourseOffering } from '../../src/types';
import { normalizeCode, normalizePersianText } from '../../src/domain/import-validator';
import { clockMinutes, normalizedClassDay } from '../../src/domain/plan-conflicts';

export interface SyncReconciliationResult {
  ok: boolean;
  offerings: CourseOffering[];
  acceptedRecords: number;
  duplicateRecords: number;
  errors: string[];
}

type UnknownRecord = Record<string, unknown>;

function objectValue(value: unknown): UnknownRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : undefined;
}

function textValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function latinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

const clockToken = String.raw`(?<!\d)\d{1,2}:\d{2}(?!\d)`;
const clockRange = new RegExp(`(${clockToken})\\s*(?:[-–—]|تا)\\s*(${clockToken})`);
const weekdayTokens = /(?<![\p{L}\p{M}])(?:چهار\s*شنبه|پنج\s*شنبه|یک\s*شنبه|دو\s*شنبه|سه\s*شنبه|جمعه|شنبه)(?![\p{L}\p{M}])/gu;

function parseSchedule(record: UnknownRecord, courseClass: UnknownRecord): {
  day: string;
  startTime: string;
  endTime: string;
} | null {
  const schedule = normalizePersianText(textValue(courseClass.schedule ?? record.schedule));
  let day: ReturnType<typeof normalizedClassDay>;
  let startTime: string;
  let endTime: string;

  if (schedule) {
    // Older extensions can emit the first weekday as a hint even when the
    // raw cell has multiple meetings. Never let a hint hide original data.
    const days = [...schedule.matchAll(weekdayTokens)];
    const original = latinDigits(schedule);
    const clocks = [...original.matchAll(new RegExp(clockToken, 'g'))];
    const range = clockRange.exec(original);
    if (days.length !== 1 || clocks.length !== 2 || !range) return null;
    day = normalizedClassDay(days[0][0]);
    [, startTime, endTime] = range;
  } else {
    day = normalizedClassDay(normalizePersianText(textValue(courseClass.parsedScheduleDay ?? record.parsedScheduleDay)));
    startTime = latinDigits(textValue(courseClass.parsedScheduleStart ?? record.parsedScheduleStart));
    endTime = latinDigits(textValue(courseClass.parsedScheduleEnd ?? record.parsedScheduleEnd));
  }

  const start = clockMinutes(startTime);
  const end = clockMinutes(endTime);
  if (!day || start === null || end === null || start >= end) return null;
  return {
    // Preserve the serialized Tuesday spelling used by existing composite IDs.
    day: day === 'سه‌شنبه' ? 'سه شنبه' : day,
    startTime: startTime.padStart(5, '0'),
    endTime: endTime.padStart(5, '0'),
  };
}

function findCourse(courseCode: string, courseName: string, courses: Course[]): Course | undefined {
  if (courseCode) {
    const code = normalizeCode(courseCode);
    const matches = courses.filter((course) => {
      if (course.active === false) return false;
      const candidates = [
        course.code,
        ...(course.alternateCodes ?? []),
        ...(course.courseCodes ?? [])
          .filter(item => item.active !== false &&
            item.entryYear === undefined && !item.majorId && !item.trackId)
          .map(item => item.code),
      ];
      return candidates.some((candidate) => normalizeCode(candidate) === code);
    });
    if (matches.length !== 1) return undefined;
    // Codes are explicit identifiers. If their title disagrees with the catalog,
    // refuse publication until a human verifies the actual code/alias.
    if (courseName && normalizePersianText(matches[0].name) !== normalizePersianText(courseName)) {
      return undefined;
    }
    return matches[0];
  }

  // A title by itself cannot prove an Educationalyar-to-catalog mapping:
  // even an identical name can exist in multiple degrees/curricula.
  return undefined;
}

function strictInteger(value: unknown): number | undefined {
  const normalized = latinDigits(textValue(value));
  if (!/^\d+$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function normalizedRecord(
  raw: UnknownRecord,
  termId: string,
  campusId: string,
  courses: Course[],
): { offering?: CourseOffering; error?: string } {
  const course = objectValue(raw.course) ?? raw;
  const courseClass = objectValue(raw.courseClass) ?? raw;
  const courseCode = textValue(course.courseCode ?? raw.courseCode ?? course.code);
  const courseName = textValue(course.courseName ?? raw.courseName ?? course.name);
  const groupCode = textValue(courseClass.group ?? courseClass.groupCode ?? raw.group ?? raw.groupCode);
  const instructor = textValue(courseClass.instructor ?? raw.instructor ?? raw.teacher);
  const sourceRef = textValue(courseClass.courseClassRef ?? raw.courseClassRef);
  const offeringCode = textValue(courseClass.offeringCode ?? raw.offeringCode);
  const schedule = parseSchedule(raw, courseClass);
  const capacity = strictInteger(courseClass.capacity ?? raw.capacity);

  if (!courseCode && !courseName) return { error: 'کد و نام درس هر دو خالی‌اند.' };
  if (!groupCode) return { error: `گروه درس «${courseName || courseCode}» مشخص نیست.` };
  if (!instructor) return { error: `استاد درس «${courseName || courseCode}» مشخص نیست.` };
  if (!schedule) {
    return { error: `زمان‌بندی درس «${courseName || courseCode}» باید یک جلسه با روز و بازهٔ معتبر باشد؛ رکورد وارد نشد.` };
  }
  if (capacity === undefined || capacity <= 0) {
    return { error: `ظرفیت معتبر برای درس «${courseName || courseCode}» موجود نیست.` };
  }

  const matchedCourse = findCourse(courseCode, courseName, courses);
  if (!matchedCourse) {
    return { error: `تطبیق یکتایی برای درس «${courseName || courseCode}» پیدا نشد.` };
  }

  const normalizedCode = normalizeCode(courseCode || matchedCourse.code) || normalizeCode(matchedCourse.id);
  const identityPart = sourceRef && sourceRef !== 'UNKNOWN' && sourceRef.length > 3
    ? `ref:${matchedCourse.id}:${sourceRef}`
    : offeringCode
      ? `offering:${matchedCourse.id}:${normalizedCode}:${offeringCode}`
      : groupCode && instructor && schedule.day && schedule.startTime && schedule.endTime
        ? `composite:${matchedCourse.id}:${normalizedCode}:${groupCode}:${normalizePersianText(instructor)}:${schedule.day}:${schedule.startTime}:${schedule.endTime}`
        : '';

  if (!identityPart) return { error: `شناسهٔ پایدار برای ارائهٔ درس «${courseName || courseCode}» قابل ساخت نیست.` };

  const sourceIdentity = `educationalyar:${termId}:${campusId}:${identityPart}`;
  const id = `off-sync-${crypto.createHash('sha256').update(sourceIdentity).digest('hex').slice(0, 24)}`;
  const sourceExam = textValue(courseClass.exam ?? raw.exam);

  return {
    offering: {
      id,
      sourceIdentity,
      termId,
      campusId,
      courseId: matchedCourse.id,
      rawCourseCode: courseCode || matchedCourse.code,
      rawCourseName: courseName || matchedCourse.name,
      groupCode,
      instructor,
      dayOfWeek: schedule.day,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      capacity,
      // The current extension export does not expose a trustworthy enrolled count.
      // Keep the required legacy field at its neutral initial value and make the limitation explicit.
      enrolledCount: 0,
      enrolledCountKnown: false,
      examDate: sourceExam || undefined,
      notes: 'تعداد ثبت‌نام‌شدگان در خروجی منبع موجود نبود؛ این مقدار از آموزشیار تأیید نشده است.',
      source: 'extension',
      active: true,
    },
  };
}

/**
 * Reconciles a complete set of source records atomically. It never deactivates offerings
 * that are absent from a snapshot, because partial source coverage cannot prove removal.
 */
export function reconcileSyncRecords(input: {
  records: UnknownRecord[];
  termId: string;
  campusId: string;
  courses: Course[];
}): SyncReconciliationResult {
  const { records, termId, campusId, courses } = input;
  const errors: string[] = [];
  if (records.length === 0) {
    return {
      ok: false,
      offerings: [],
      acceptedRecords: 0,
      duplicateRecords: 0,
      errors: ['هیچ رکوردی برای تطبیق دریافت نشد.'],
    };
  }
  const byIdentity = new Map<string, CourseOffering>();
  let duplicateRecords = 0;

  records.forEach((record, index) => {
    const result = normalizedRecord(record, termId, campusId, courses);
    if (!result.offering) {
      errors.push(`رکورد ${index + 1}: ${result.error ?? 'ساختار رکورد نامعتبر است.'}`);
      return;
    }

    const existing = byIdentity.get(result.offering.sourceIdentity!);
    if (existing) {
      if (JSON.stringify(existing) !== JSON.stringify(result.offering)) {
        errors.push(`رکورد ${index + 1}: یک شناسهٔ منبع با اطلاعات متناقض تکرار شده است.`);
      } else {
        duplicateRecords += 1;
      }
      return;
    }
    byIdentity.set(result.offering.sourceIdentity!, result.offering);
  });

  if (errors.length > 0) {
    return { ok: false, offerings: [], acceptedRecords: 0, duplicateRecords, errors };
  }

  return {
    ok: true,
    offerings: [...byIdentity.values()],
    acceptedRecords: byIdentity.size,
    duplicateRecords,
    errors: [],
  };
}
