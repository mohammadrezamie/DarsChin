import * as jalaali from 'jalaali-js';
import { normalizedExamDay, normalizedExamStart } from '../domain/plan-conflicts';
import type { CourseEligibilityResult } from '../types';

export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const { gy, gm, gd } = jalaali.toGregorian(jy, jm, jd);
  return [gy, gm, gd];
}

const pad = (value: number) => value.toString().padStart(2, '0');

export function calendarExam(raw?: string | null) {
  const day = normalizedExamDay(raw);
  if (!day) return null;
  const [year, month, date] = day.split('/').map(Number);
  let gregorian: [number, number, number];
  if (year >= 1300 && year < 1500) {
    if (!jalaali.isValidJalaaliDate(year, month, date)) return null;
    gregorian = jalaliToGregorian(year, month, date);
  } else if (year >= 1900 && year < 2200) {
    // ISO-format calendar feeds may supply a modern Gregorian date instead.
    const normalized = new Date(Date.UTC(year, month - 1, date));
    if (normalized.getUTCMonth() !== month - 1 || normalized.getUTCDate() !== date) return null;
    gregorian = [year, month, date];
  } else {
    return null;
  }
  const [gy, gm, gd] = gregorian;
  return { day, gregorianDay: `${gy}${pad(gm)}${pad(gd)}`, start: normalizedExamStart(raw)?.minute ?? null };
}

const escapeText = (value: string) => value
  .replace(/\\/g, '\\\\')
  .replace(/\r\n|\r|\n/g, '\\n')
  .replace(/([,;])/g, '\\$1');

type ExportExam = Pick<CourseEligibilityResult, 'offeringId' | 'courseId' | 'courseName' | 'examDate' | 'instructor'>;

export function generateExamsICS(courses: readonly ExportExam[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Darschyn//Exam Schedule//FA', 'CALSCALE:GREGORIAN'];
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  for (const course of courses) {
    const exam = calendarExam(course.examDate);
    if (!exam) continue;

    const start = exam.start === null ? null
      : exam.gregorianDay + 'T' + pad(Math.floor(exam.start / 60)) + pad(exam.start % 60) + '00';

    lines.push('BEGIN:VEVENT',
      `UID:${escapeText(course.offeringId || course.courseId)}-${exam.gregorianDay}@darschyn.local`,
      `DTSTAMP:${dtStamp}`,
      start ? `DTSTART;TZID=Asia/Tehran:${start}` : `DTSTART;VALUE=DATE:${exam.gregorianDay}`,
      `SUMMARY:${escapeText(`امتحان ${course.courseName}`)}`,
      `DESCRIPTION:${escapeText(`تاریخ امتحان: ${course.examDate} - استاد: ${course.instructor || 'نامشخص'}${start ? '' : ' - ساعت امتحان نامشخص است.'}`)}`);
    // Date-only reminders are not a claim that the exam occupies the whole day.
    if (!start) lines.push('TRANSP:TRANSPARENT');
    lines.push('END:VEVENT');
  }

  return [...lines, 'END:VCALENDAR', ''].join('\r\n');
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
