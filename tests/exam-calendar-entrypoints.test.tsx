import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExamCalendar } from '../src/components/ExamCalendar';
import { SchedulePlanner } from '../src/components/SchedulePlanner';
import type { CourseEligibilityResult } from '../src/types';
import { generateExamsICS, prepareExamCalendarExport, serializeExamCalendar } from '../src/utils/calendar';

const event = (id: string, examDate: string): CourseEligibilityResult => ({
  offeringId: id, courseId: id, courseName: 'Synthetic ' + id, courseCode: 'SYN-' + id,
  groupCode: id, instructor: 'Synthetic instructor', units: 2, category: 'تخصصی',
  dayOfWeek: 'شنبه', startTime: '09:00', endTime: '10:00', examDate,
  capacity: 30, enrolledCount: 0, overallStatus: 'AVAILABLE', canSelect: true,
  isEligible: true, primaryReason: '', allReasons: [], missingPrerequisites: [], missingCorequisites: [],
});

describe('student exam calendar and downloadable ICS', () => {
  it('groups equivalent Persian and local timestamp dates, sorts by minutes, and separates invalid dates', () => {
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[
      event('Later', '1405-1-21T11:00:00'),
      event('Earlier', '۱۴۰۵/۰۱/۲۱ - ۹:۰۰'),
      event('Unknown time', '1405/01/21'),
      event('Invalid', '1405/01/211 - 09:00'),
    ]} />);
    expect(html).toContain('فشرده (3 امتحان)');
    expect(html).toContain('ساعت ۰۹:۰۰');
    expect(html).toContain('ساعت ۱۱:۰۰');
    expect(html.indexOf('Synthetic Earlier')).toBeLessThan(html.indexOf('Synthetic Later'));
    expect(html.indexOf('Synthetic Later')).toBeLessThan(html.indexOf('Synthetic Unknown time'));
    expect(html.indexOf('دروس بدون تاریخ امتحان مشخص')).toBeLessThan(html.indexOf('Synthetic Invalid'));
    expect(html).not.toContain('1405/01/211');
  });

  it('names unverified same-day exams without calling them overlaps', () => {
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[
      event('No end', '2026-04-10T08:00'),
      event('Published range', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۰۰'),
      event('Different day', '2026-04-11T08:00'),
    ]} />);
    const review = html.match(/<p[^>]*data-testid="exam-calendar-time-review"[^>]*>(.*?)<\/p>/)?.[1];
    expect(review).toContain('<bdi>Synthetic No end</bdi>');
    expect(review).toContain('<bdi>Synthetic Published range</bdi>');
    expect(review).not.toContain('Synthetic Different day');
    expect(review).toContain('تداخل قطعی نیست');
  });

  it('does not use the unverified exam warning for verified adjacency or a confirmed overlap', () => {
    for (const second of ['2026-04-10 10:00 - 11:00', '2026-04-10 09:30 - 11:00']) {
      const html = renderToStaticMarkup(<ExamCalendar selectedItems={[
        event('First', '2026-04-10 09:00 - 10:00'), event('Second', second),
      ]} />);
      expect(html).toContain('فشرده (2 امتحان)');
      expect(html).not.toContain('exam-calendar-time-review');
    }
  });

  it('distinguishes confirmed conflict pairs, unknown windows, and adjacent or alternate groups in the day card', () => {
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[
      event('First', '1405/01/21 09:00 - 10:00'),
      { ...event('Alternate', '2026-04-10 09:15 - 09:25'), courseId: 'First' },
      event('Overlap', '2026-04-10 09:30 - 10:00'),
      event('Adjacent', '2026-04-10 10:00 - 10:30'),
      event('Needs check', '2026-04-10'),
      event('Tomorrow', '2026-04-11 09:30 - 10:00'),
    ]} />);
    const confirmed = html.match(/<div[^>]*data-testid="exam-calendar-confirmed-conflicts"[^>]*>(.*?)<\/div>/)?.[1];
    const review = html.match(/<p[^>]*data-testid="exam-calendar-time-review"[^>]*>(.*?)<\/p>/)?.[1];
    expect(confirmed, 'confirmed overlap section is present').toBeDefined();
    expect(confirmed).toContain('<bdi>Synthetic First</bdi>');
    expect(confirmed).toContain('<bdi>Synthetic Overlap</bdi>');
    for (const unrelated of ['Alternate', 'Adjacent', 'Needs check', 'Tomorrow']) {
      expect(confirmed).not.toContain('Synthetic ' + unrelated);
    }
    expect(review).toContain('<bdi>Synthetic Needs check</bdi>');
    expect(review).not.toContain('Synthetic Tomorrow');
  });

  it('exports equivalent dates and verified times without inventing unknown clocks or exam lengths', () => {
    const calendar = generateExamsICS([
      event('Persian', '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰'),
      event('ISO', '1405-01-21T23:30:00'),
      event('Date only', '1405/01/21'),
      event('Invalid', '1405/13/01'),
      event('Overflow', '1405/01/211 - 09:00'),
    ]);
    expect(calendar).toContain('DTSTART:20260410T053000Z');
    expect(calendar).toContain('DTSTART:20260410T200000Z');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260410');
    expect(calendar).not.toContain('DTEND');
    expect(calendar).not.toContain('Synthetic Invalid');
    expect(calendar).not.toContain('Synthetic Overflow');
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });
  it('exports a verified start without an end as a transparent timed reminder', () => {
    const row = event('Start only', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰');
    const calendar = generateExamsICS([row]).replace(/\r\n[ \t]/g, '');
    expect(calendar).toContain('DTSTART:20260410T053000Z');
    expect(calendar).not.toContain('DTEND:');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).toContain('ساعت پایان اعلام نشده');
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[row]} />);
    expect(html).toContain('۰۹:۰۰');
    expect(html).toContain('ساعت پایان اعلام نشده');
  });

  it('keeps an announced exam end in the visible local range and in the calendar download', () => {
    const row = event('Announced range', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰');
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[row]} />);
    expect(html).toContain('۰۹:۰۰–۱۰:۳۰');
    const calendar = generateExamsICS([row]);
    expect(calendar).toContain('DTSTART:20260410T053000Z');
    expect(calendar).toContain('DTEND:20260410T070000Z');
  });

  it('cannot add an end instant when Tehran repeats the announced end clock', () => {
    const calendar = generateExamsICS([event('Repeated end', '2021-09-21 22:00 - 23:30')]);
    expect(calendar).toContain('DTSTART:20210921T173000Z');
    expect(calendar).not.toContain('DTEND');
    expect(calendar.replace(/\r\n[ \t]/g, '')).toContain('زمان پایان دقیق قابل تأیید نیست');
  });

  it('round-trips long bilingual calendar fields without splitting UTF-8 characters', () => {
    const title = 'آزمایشگاه معماری کامپیوتر؛ Computer Architecture, Lab 🧪 '.repeat(3).trim();
    const instructor = 'نام خانوادگی, Family;Name' + '\n' + 'گروه دوم';
    const raw = '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰';
    const calendar = generateExamsICS([{ ...event('long-local-title', raw), courseName: title, instructor }]);
    const lines = calendar.split('\r\n');
    expect(lines.filter(line => line.startsWith(' ')).length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    const unfolded = calendar.replace(/\r\n[ \t]/g, '');
    const unescape = (line: string) => line.replace(/\\([nN,;\\])/g, (_, value: string) =>
      value.toLowerCase() === 'n' ? '\n' : value);
    const properties = unfolded.split('\r\n');
    expect(unescape(properties.find(line => line.startsWith('SUMMARY:')) ?? '')).toBe(`SUMMARY:امتحان ${title}`);
    expect(unescape(properties.find(line => line.startsWith('DESCRIPTION:')) ?? '')).toBe(`DESCRIPTION:تاریخ امتحان: ${raw} - استاد: ${instructor} - ساعت پایان اعلام نشده؛ این فقط یادآور ساعت شروع است.`);
    expect(properties).toContain('DTSTART:20260410T053000Z');
  });

  it('preserves historical Tehran DST and does not invent an instant for skipped or repeated clocks', () => {
    const calendar = generateExamsICS([
      event('Summer DST', '2021-06-01T09:00:00'),
      event('Modern summer', '2026-06-01T09:00:00'),
      event('Skipped clock', '2021-03-22T00:30:00'),
      event('Repeated clock', '2021-09-21T23:30:00'),
    ]);
    const unfolded = calendar.replace(/\r\n[ \t]/g, '');
    expect(calendar).toContain('DTSTART:20210601T043000Z');
    expect(calendar).toContain('DTSTART:20260601T053000Z');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20210322');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20210921');
    expect(calendar).not.toContain('TZID=');
    const reminders = calendar.split('BEGIN:VEVENT').slice(1);
    expect(reminders).toHaveLength(4);
    for (const reminder of reminders) {
      expect(reminder).toContain('TRANSP:TRANSPARENT');
      expect(reminder).not.toContain('DTEND:');
    }
    expect(unfolded.match(/تبدیل زمان محلی تهران به زمان دقیق قابل تأیید نیست/g)).toHaveLength(2);
    expect(unfolded.match(/ساعت پایان اعلام نشده/g)).toHaveLength(2);
  });

  it('exports an offset-bearing space-separated timestamp only as a transparent date reminder', () => {
    const calendar = generateExamsICS([event('Offset', '2026-04-10 09:00-03:30')]);
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260410');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).not.toContain('DTSTART:20260410T053000Z');
  });

  it('keeps a date-only reminder when a decorated range has an imprecise start', () => {
    const calendar = generateExamsICS([event('Decorated range', '2026-04-10 - 08:15:30 - 09:00')]);
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260410');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).not.toContain('DTSTART:20260410T053000Z');
  });

  it.each(['2026-04-10 - 08:15 - 08:14', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۰۹:۰۰'])(
    'retains the day but does not publish a timed event for an invalid range: %s',
    (examDate) => {
      const row = event('Invalid range', examDate);
      const html = renderToStaticMarkup(<ExamCalendar selectedItems={[row]} />);
      expect(html).toContain('Synthetic Invalid range');
      expect(html).toContain('نامشخص');
      const calendar = generateExamsICS([row]);
      expect(calendar).toContain('DTSTART;VALUE=DATE:20260410');
      expect(calendar).toContain('TRANSP:TRANSPARENT');
      expect(calendar).not.toContain('DTSTART:');
    },
  );

  it('keeps date-only reminders transparent and rejects impossible calendar dates', () => {
    const calendar = generateExamsICS([
      event('Gregorian', '2026-04-10T08:30:00'),
      event('Unknown offset', '1405-01-21T09:00+03:30'),
      event('Invalid Gregorian', '2026-02-29T08:30:00'),
      event('Invalid Jalali', '1405/07/31'),
    ]);
    expect(calendar).toContain('DTSTART:20260410T050000Z');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260410');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).not.toContain('DTSTART:20260410T053000Z');
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});

const planner = (rows: CourseEligibilityResult[]) => renderToStaticMarkup(
  <SchedulePlanner evaluations={rows} selectedOfferingIds={rows.map(row => row.offeringId)}
    onToggleScheduleOffering={() => {}} onClearSchedule={() => {}} />,
);
const exportButton = (html: string) => html.match(/<button[^>]*id="btnExportICS"[^>]*>/)?.[0];

describe('student planner exam calendar download', () => {
  it('disables an empty download and explains that selected exams have no usable date', () => {
    const html = planner([event('invalid', '1405/07/31'), event('unknown', '')]);
    expect(exportButton(html)).toContain('disabled');
    expect(html).toContain('هیچ تاریخ معتبری برای خروجی تقویم وجود ندارد');
  });

  it('keeps a date-only calendar exportable while explaining omitted selections', () => {
    const html = planner([event('valid-date-only', '1405/01/21'), event('invalid', '2026-02-31')]);
    expect(exportButton(html)).toBeDefined();
    expect(exportButton(html)).not.toContain('disabled=""');
    expect(html).toContain('درس بدون تاریخ معتبر در فایل تقویم قرار نمی‌گیرد');
  });

  it('shows exactly what the shared export snapshot includes before download', () => {
    const rows = [
      event('Window complete', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۰۰'),
      event('Start only', '2026-04-11 08:15'),
      event('Date only', '2026-04-12'),
      event('Time zone ambiguity', '2021-09-21T23:30'),
      event('Unverified date', '۱۴۰۵/۰۱/۲۱ یا ۱۴۰۵/۰۱/۲۲'),
    ];
    const snapshot = prepareExamCalendarExport(rows);
    expect(snapshot.counts).toEqual({ interval: 1, startOnly: 1, dateOnly: 2, omitted: 1 });
    const output = serializeExamCalendar(snapshot);
    expect(output.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(output.match(/TRANSP:TRANSPARENT/g)).toHaveLength(3);
    expect(output.match(/DTEND:/g)).toHaveLength(1);
    expect(output).not.toContain('Unverified date');
    const html = planner(rows);
    expect(exportButton(html)).toContain('aria-describedby="exam-export-coverage"');
    for (const text of ['۱ امتحان با شروع و پایان', '۱ یادآور ساعت شروع', '۲ یادآور فقط تاریخ', '۱ درس بدون تاریخ معتبر']) {
      expect(html).toContain(text);
    }
  });

  it('does not imply missing dates for an empty student plan', () => {
    const html = planner([]);
    expect(exportButton(html)).toContain('disabled');
    expect(html).not.toContain('هیچ تاریخ معتبری');
    expect(html).not.toContain('درس بدون تاریخ معتبر');
  });
});

describe('exam calendar coverage for legacy plans with several saved groups', () => {
  const later = { ...event('legacy-b', '2026-04-12 11:00 - 12:00'), courseId: 'legacy-course', courseName: 'Synthetic legacy course' };
  const earlier = { ...event('legacy-a', '2026-04-10 09:00 - 10:00'), courseId: 'legacy-course', courseName: 'Synthetic legacy course' };
  const known = event('independent', '2026-04-11 08:15 - 09:00');

  it.each([[earlier, later], [later, earlier]])('does not export either competing saved group in any order', (first, second) => {
    const rows = [first, known, second];
    const snapshot = prepareExamCalendarExport(rows);
    expect(snapshot.counts).toEqual({ interval: 1, startOnly: 0, dateOnly: 0, omitted: 0 });
    const output = serializeExamCalendar(snapshot);
    expect(output.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(output).toContain('UID:independent-20260411@darschyn.local');
    expect(output).not.toContain('legacy-a-');
    expect(output).not.toContain('legacy-b-');
    const html = planner(rows);
    expect(html).toContain('گروه اول مشخص نیست');
    expect(html).toContain('Synthetic legacy course');
    expect(html).not.toContain('درس بدون تاریخ معتبر');
    expect(exportButton(html)).toContain('aria-describedby="exam-export-coverage"');
  });

  it('disables empty downloads, then restores exactly the explicitly saved group', () => {
    const html = planner([earlier, later]);
    expect(exportButton(html)).toMatch(/\sdisabled(?:=""|(?=\s|>))/);
    expect(html).toContain('گروه اول مشخص نیست');
    expect(html).not.toContain('هیچ تاریخ معتبری');
    const restored = generateExamsICS([later]);
    expect(restored).toContain('UID:legacy-b-20260412@darschyn.local');
    expect(restored).not.toContain('legacy-a-');
    expect(exportButton(planner([later]))).not.toMatch(/\sdisabled(?:=""|(?=\s|>))/);
  });
});

describe('exam dates that need source review', () => {
  const ambiguous = [
    '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ یا ۱۴۰۵/۰۱/۲۲، ۱۰:۰۰',
    '2026-04-10 23:30 – 2026-04-11 00:30',
    '1405/01/21 09:00\n2026-04-10 10:00',
    '1405/01/21 – 1405/13/01',
  ];

  it.each(ambiguous)('does not group or export the first date from %s', (examDate) => {
    const row = event('Check source', examDate);
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[row, event('Confirmed', '2026-04-10')]} />);
    expect(html).not.toContain('فشرده (2 امتحان)');
    expect(generateExamsICS([row])).not.toContain('BEGIN:VEVENT');
    expect(exportButton(planner([row]))).toContain('disabled');
    const review = html.match(/<div[^>]*data-testid="exam-calendar-date-review"[^>]*>(.*?)<\/div>/)?.[1];
    expect(review).toContain('Synthetic Check source');
    expect(review).not.toContain('Synthetic Confirmed');
  });

  it('keeps only confirmed days in a mixed export and keeps the original unverified time policy', () => {
    const rows = [
      event('Mixed separators', '2026-04/10 09:00'),
      event('Check source', ambiguous[0]),
      event('Original promise', '2026-04-11 08:15:30 – 09:00'),
      event('Confirmed interval', '2026-04-12 08:15 – 09:00'),
    ];
    const calendar = generateExamsICS(rows);
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(calendar).not.toContain('Synthetic Mixed separators');
    expect(calendar).not.toContain('Synthetic Check source');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260411');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).toContain('DTSTART:20260412T044500Z');
    expect(calendar).toContain('DTEND:20260412T053000Z');
  });
});

describe('saved-plan conflict coverage summary', () => {
  const valid = event('verified', '2026-04-10 09:00 - 10:00');
  const uncertain = {
    ...event('needs review', '۱۴۰۵/۰۱/۲۱ یا ۱۴۰۵/۰۱/۲۲'),
    dayOfWeek: 'unknown', startTime: '09:00', endTime: '08:00',
  };

  it('does not show a clean conflict verdict for incomplete selected class and exam records', () => {
    const html = planner([valid, uncertain]);
    expect(html).toContain('بررسی تداخل کامل نیست');
    expect(html).toContain('کلاس با روز یا ساعت نامشخص');
    expect(html).toContain('امتحان بدون تاریخ قابل تأیید');
    expect(html).not.toContain('بدون تداخل');
  });

  it('preserves confirmed conflicts alongside incomplete coverage', () => {
    const html = planner([valid, { ...event('clash', '2026-04-11'), startTime: '09:30', endTime: '10:30' }, uncertain]);
    expect(html).toContain('بررسی تداخل کامل نیست');
    expect(html).toContain('مورد تداخل');
    expect(html).toContain('تداخل ساعت کلاسی');
  });

  it('checks a valid off-grid class and keeps distinct dates and adjacent classes clean', () => {
    const early = { ...valid, startTime: '06:00', endTime: '07:00' };
    const next = { ...event('adjacent', '2026-04-11'), startTime: '07:00', endTime: '08:00' };
    const html = planner([early, next]);
    expect(html).toContain('بدون تداخل');
    expect(html).not.toContain('بررسی تداخل کامل نیست');
    expect(html).not.toContain('کلاس با روز یا ساعت نامشخص');
  });

  it('does not offer a conflict verdict when there is no saved class to compare', () => {
    const html = planner([]);
    expect(html).not.toContain('بدون تداخل');
    expect(html).not.toContain('بررسی تداخل کامل نیست');
  });
});
