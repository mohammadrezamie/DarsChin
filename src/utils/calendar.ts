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

function tehranExamInstant(day: string, minute: number): string | null {
  try {
    const [year, month, date] = [day.slice(0, 4), day.slice(4, 6), day.slice(6)].map(Number);
    const local = Date.UTC(year, month - 1, date, Math.floor(minute / 60), minute % 60);
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran', calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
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
    // An environment without named timezone data must not fabricate an offset.
    return null;
  }
}

type ExportExam = Pick<CourseEligibilityResult, 'offeringId' | 'courseId' | 'courseName' | 'examDate' | 'instructor'>;

export function generateExamsICS(courses: readonly ExportExam[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darschyn//Exam Schedule//FA', 'CALSCALE:GREGORIAN'];
  const dtStamp = utcStamp(new Date());

  for (const course of courses) {
    const exam = calendarExam(course.examDate);
    if (!exam) continue;

    const start = exam.start === null ? null : tehranExamInstant(exam.gregorianDay, exam.start);
    const candidateEnd = start && exam.end !== null ? tehranExamInstant(exam.gregorianDay, exam.end) : null;
    const end = start && candidateEnd && candidateEnd > start ? candidateEnd : null;
    const timingNote = start
      ? exam.end !== null && !end ? ' - زمان پایان دقیق قابل تأیید نیست؛ ساعت اعلام‌شده را جداگانه بررسی کن.' : ''
      : exam.start === null ? ' - ساعت امتحان نامشخص است.'
        : ' - تبدیل زمان محلی تهران به زمان دقیق قابل تأیید نیست؛ ساعت اعلام‌شده را جداگانه بررسی کن.';

    lines.push('BEGIN:VEVENT',
      `UID:${escapeText(course.offeringId || course.courseId)}-${exam.gregorianDay}@darschyn.local`,
      `DTSTAMP:${dtStamp}`,
      start ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${exam.gregorianDay}`,
      ...(end ? [`DTEND:${end}`] : []),
      `SUMMARY:${escapeText(`امتحان ${course.courseName}`)}`,
      `DESCRIPTION:${escapeText(`تاریخ امتحان: ${course.examDate} - استاد: ${course.instructor || 'نامشخص'}${timingNote}`)}`);
    // Date-only reminders are not a claim that the exam occupies the whole day.
    if (!start) lines.push('TRANSP:TRANSPARENT');
    lines.push('END:VEVENT');
  }

  return [...lines, 'END:VCALENDAR', ''].map(foldContentLine).join('\r\n');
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
