import { normalizedExamDate, normalizedExamWindow } from '../domain/plan-conflicts';
import type { CourseEligibilityResult } from '../types';

export function calendarExam(raw?: string | null) {
  const date = normalizedExamDate(raw);
  if (!date) return null;
  const window = normalizedExamWindow(raw);
  return { ...date, start: window?.minute ?? null, end: window?.end ?? null };
}

const escapeText = (value: string) => value
  .replace(/\\/g, '\\\\')
  .replace(/\r\n|\r|\n/g, '\\n')
  .replace(/([,;])/g, '\\$1');

const utf8 = new TextEncoder();

// RFC 5545 folds physical lines at 75 UTF-8 octets, including continuation whitespace.
function foldContentLine(line: string): string {
  if (utf8.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let part = '';
  let bytes = 0;
  for (const character of line) {
    const width = utf8.encode(character).length;
    if (bytes + width > 75) {
      parts.push(part);
      part = ' ';
      bytes = 1;
    }
    part += character;
    bytes += width;
  }
  parts.push(part);
  return parts.join('\r\n');
}

const utcStamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

function makeTehranFormatter(): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran', calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
  } catch {
    // An environment without named timezone data must not fabricate an offset.
    return null;
  }
}

function tehranExamInstant(formatter: Intl.DateTimeFormat | null, day: string, minute: number): string | null {
  if (!formatter) return null;
  try {
    const [year, month, date] = [day.slice(0, 4), day.slice(4, 6), day.slice(6)].map(Number);
    const local = Date.UTC(year, month - 1, date, Math.floor(minute / 60), minute % 60);
    const wallClock = (instant: number) => {
      const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, Number(part.value)]));
      return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    };
    // Sample both sides of any nearby Tehran clock change and round-trip each candidate.
    // A skipped or repeated wall clock is not a uniquely verified instant.
    const sampleWindow = 36 * 60 * 60 * 1000;
    const offsets = new Set([local - sampleWindow, local, local + sampleWindow].map(t => wallClock(t) - t));
    const matches = [...offsets].map(offset => local - offset).filter(t => wallClock(t) === local);
    return matches.length === 1 ? utcStamp(new Date(matches[0])) : null;
  } catch {
    return null;
  }
}

type ExportExam = Pick<CourseEligibilityResult, 'offeringId' | 'courseId' | 'courseName' | 'examDate' | 'instructor'>;
type CalendarEntry = Readonly<{
  uid: string;
  day: string;
  start: string | null;
  end: string | null;
  title: string;
  description: string;
}>;

export interface ExamCalendarExport {
  readonly entries: readonly CalendarEntry[];
  readonly ambiguousCourses: readonly Readonly<{ id: string; name: string }>[];
  readonly counts: Readonly<{ interval: number; startOnly: number; dateOnly: number; omitted: number }>;
}

/** Prepare the same verified snapshot for the download explanation and its bytes. */
export function prepareExamCalendarExport(courses: readonly ExportExam[]): ExamCalendarExport {
  const entries: CalendarEntry[] = [];
  const savedGroups = new Map<string, { firstOfferingId: string; name: string; ambiguous: boolean }>();
  for (const { courseId, offeringId, courseName } of courses) {
    const saved = savedGroups.get(courseId);
    if (!saved) savedGroups.set(courseId, { firstOfferingId: offeringId, name: courseName, ambiguous: false });
    else if (saved.firstOfferingId !== offeringId) saved.ambiguous = true;
  }
  const ambiguousCourses = [...savedGroups].flatMap(([id, saved]) =>
    saved.ambiguous ? [{ id, name: saved.name }] : []
  );
  const counts = { interval: 0, startOnly: 0, dateOnly: 0, omitted: 0 };
  let formatter: Intl.DateTimeFormat | null | undefined;
  for (const course of courses) {
    // Do not turn unverifiable legacy group choices into calendar commitments.
    if (savedGroups.get(course.courseId)?.ambiguous) continue;
    const exam = calendarExam(course.examDate);
    if (!exam) { counts.omitted++; continue; }

    if (exam.start !== null && formatter === undefined) formatter = makeTehranFormatter();
    const start = exam.start === null ? null : tehranExamInstant(formatter ?? null, exam.gregorianDay, exam.start);
    const candidateEnd = start && exam.end !== null
      ? tehranExamInstant(formatter ?? null, exam.gregorianDay, exam.end) : null;
    const end = start && candidateEnd && candidateEnd > start ? candidateEnd : null;
    let timingNote = '';
    if (end) counts.interval++;
    else if (start) {
      counts.startOnly++;
      timingNote = exam.end === null ? ' - ساعت پایان اعلام نشده؛ این فقط یادآور ساعت شروع است.'
        : ' - زمان پایان دقیق قابل تأیید نیست؛ ساعت اعلام‌شده را جداگانه بررسی کن.';
    } else {
      counts.dateOnly++;
      timingNote = exam.start === null ? ' - ساعت امتحان نامشخص است.'
        : ' - تبدیل زمان محلی تهران به زمان دقیق قابل تأیید نیست؛ ساعت اعلام‌شده را جداگانه بررسی کن.';
    }
    entries.push({
      uid: `${course.offeringId || course.courseId}-${exam.gregorianDay}@darschyn.local`,
      day: exam.gregorianDay,
      start,
      end,
      title: `امتحان ${course.courseName}`,
      description: `تاریخ امتحان: ${course.examDate} - استاد: ${course.instructor || 'نامشخص'}${timingNote}`,
    });
  }
  return { entries, counts, ambiguousCourses };
}

export function serializeExamCalendar(calendar: ExamCalendarExport): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darschyn//Exam Schedule//FA', 'CALSCALE:GREGORIAN'];
  const dtStamp = utcStamp(new Date());
  for (const { uid, day, start, end, title, description } of calendar.entries) {
    lines.push('BEGIN:VEVENT',
      `UID:${escapeText(uid)}`,
      `DTSTAMP:${dtStamp}`,
      start ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${day}`,
      ...(end ? [`DTEND:${end}`] : []),
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(description)}`);
    // Without a verified end, this is a reminder rather than a busy block.
    if (!end) lines.push('TRANSP:TRANSPARENT');
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(foldContentLine).join('\r\n');
}

export function generateExamsICS(courses: readonly ExportExam[]): string {
  return serializeExamCalendar(prepareExamCalendarExport(courses));
}

export function downloadICSFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
