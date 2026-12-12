import { describe, expect, it } from 'vitest';
import { compareAnnouncedExams, clockMinutes, detectPlanConflicts, normalizedExamDay } from '../src/domain/plan-conflicts';
import type { CourseOffering } from '../src/types';

const row = (id: string, courseId: string, overrides: Partial<CourseOffering> = {}): CourseOffering => ({
  id, courseId, termId: 'term-synthetic', campusId: 'camp-synthetic',
  groupCode: id, instructor: 'مدرس آزمایشی',
  dayOfWeek: 'سه‌شنبه', startTime: '۰۹:۰۰', endTime: '۱۰:۳۰',
  capacity: 30, enrolledCount: 0, source: 'manual', active: true,
  ...overrides,
});
describe('authoritative clash engine for confirmed course selections', () => {
  it('normalizes Persian/Arabic time and weekday variants', () => {
    expect(clockMinutes('۰۹:۲۵')).toBe(565);
    expect(clockMinutes('٠٩:٢٥')).toBe(565);
    expect(clockMinutes('9:25')).toBe(565);
    expect(clockMinutes('24:00')).toBeNull();
    const clashes=detectPlanConflicts([
      row('one','course-one'),
      row('two','course-two',{ dayOfWeek:'سهشنبه',startTime:'09:25',endTime:'11:00' }),
    ]);
    expect(clashes).toEqual([{
      kind:'CLASS',offeringIds:['one','two'],
      description:'دو کلاس انتخاب‌شده در یک روز و ساعت هم‌پوشانی دارند.',
    }]);
  });
  it('does not flag back-to-back sessions or different weekdays', () => {
    expect(detectPlanConflicts([
      row('a','course-a',{endTime:'10:00'}),
      row('b','course-b',{startTime:'10:00',endTime:'11:00'}),
      row('c','course-c',{dayOfWeek:'چهارشنبه'}),
    ])).toEqual([]);
  });
  it('rejects exactly simultaneous exam starts, not same-day different times', () => {
    const a=row('a','course-a',{ dayOfWeek:'',startTime:'',endTime:'',examDate:'۱۴۰۵/۱۰/۲۱ - ۰۹:۰۰' });
    const b=row('b','course-b',{ dayOfWeek:'',startTime:'',endTime:'',examDate:'1405/10/21 - 09:00' });
    const c=row('c','course-c',{ dayOfWeek:'',startTime:'',endTime:'',examDate:'۱۴۰۵/۱۰/۲۱ - ۱۱:۰۰' });
    expect(detectPlanConflicts([a,b,c])).toHaveLength(1);
    expect(detectPlanConflicts([a,c])).toEqual([]);
  });
  it.each([
    ['2026-04-10 10:00 - 12:00', true],
    ['2026-04-10 08:15 - 09:30', true],
    ['2026-04-10T10:00', true],
    ['2026-04-10T08:30', false],
    ['2026-04-10 10:30 - 12:00', false],
    ['2026-04-10 08:15 - 09:00', false],
    ['2026-04-10 10:00 - 09:00', false],
    ['2026-04-10', false],
    ['2026-04-11 10:00 - 12:00', false],
  ])('compares only announced windows and starts on the same day: %s', (examDate, clashes) => {
    const first = row('a', 'course-a', { dayOfWeek: 'شنبه', examDate: '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰' });
    const second = row('b', 'course-b', { dayOfWeek: 'یکشنبه', examDate });
    for (const pair of [[first, second], [second, first]]) {
      expect(detectPlanConflicts(pair).map(({kind}) => kind)).toEqual(clashes ? ['EXAM'] : []);
    }
  });
  it.each(['0000/10/14', '1405/00/14', '1405/13/14', '1405/10/00', '1405/10/32',
    '1405/10/211', '1405/10/21نامشخص', '1405/10/21/5', '1405-10-21-5'])(
    'تاریخ نامعتبر یا ناقص را زمان قطعی امتحان نمی‌داند: %s', (examDay) => {
      const examDate = examDay + ' - 09:00';
      expect(normalizedExamDay(examDate)).toBeNull();
      expect(detectPlanConflicts([
        row('a', 'course-a', {dayOfWeek: 'شنبه', examDate}),
        row('b', 'course-b', {dayOfWeek: 'یکشنبه', examDate}),
      ])).toEqual([]);
    },
  );
  it('تاریخ کوتاه فارسی و تاریخ خط‌تیره‌دار را همسان می‌خواند', () => {
    expect(normalizedExamDay('۱۴۰۵/۱/۲ - ۰۹:۰۰')).toBe('1405/01/02');
    expect(normalizedExamDay('1405-01-02')).toBe('1405/01/02');
    expect(normalizedExamDay('١٤٠٥-١-٢-٩:٠٠')).toBe('1405/01/02');
    expect(normalizedExamDay('2026-03-22T09:00:00')).toBe('2026/03/22');
  });
  it.each(['1405-10-21T09:00', '۱۴۰۵/۱۰/۲۱T۰۹:۰۰:۰۰'])(
    'compares the same announced exam start in local timestamp format %s', (examDate) => {
      expect(detectPlanConflicts([
        row('a', 'course-a', {dayOfWeek: 'شنبه', examDate: '۱۴۰۵/۱۰/۲۱ - ۰۹:۰۰'}),
        row('b', 'course-b', {dayOfWeek: 'یکشنبه', examDate}),
      ]).map(conflict => conflict.kind)).toEqual(['EXAM']);
    },
  );
  it.each(['1405-10-21T09:00Z', '1405-10-21T09:00+03:30', '1405-10-21T09:00:30',
    '1405-10-21T09:00:00 approximately 09:00', '1405-10-21T24:00', '1405-10-21T09:60'])(
    'does not infer a minute-precision local start from %s', (examDate) => {
      expect(detectPlanConflicts([
        row('a', 'course-a', {dayOfWeek: 'شنبه', examDate: '1405/10/21 - 09:00'}),
        row('b', 'course-b', {dayOfWeek: 'یکشنبه', examDate}),
      ])).toEqual([]);
    },
  );
  it.each([
    '2026-04-10 09:00-03:30', '2026-04-10 09:00 -03:30', '2026-04-10 09:00 +03:30',
    '2026-04-10 09:00:30 - 09:00', '2026-04-10 09:00 UTC',
    '2026-04-10 09:00:00.500 - 09:00',
  ])('does not treat a space-separated uncertain timestamp as a local exam start: %s', (examDate) => {
    expect(detectPlanConflicts([
      row('a', 'course-a', {dayOfWeek: 'شنبه', examDate: '2026-04-10T09:00'}),
      row('b', 'course-b', {dayOfWeek: 'یکشنبه', examDate}),
    ])).toEqual([]);
  });
  it.each(['2026-04-10 09:00', '2026-04-10 09:00:00', '2026-04-10 09:00 - 10:00',
    '2026-04-10 09:00–10:00', '1405/01/21 - 09:00 - 10:00'])(
    'preserves a verified local start in %s', (examDate) => {
      expect(detectPlanConflicts([
        row('a', 'course-a', {dayOfWeek: 'شنبه', examDate: '2026-04-10T09:00'}),
        row('b', 'course-b', {dayOfWeek: 'یکشنبه', examDate}),
      ]).map(conflict => conflict.kind)).toEqual(['EXAM']);
    },
  );
  it('does not invent a definite clash from an unannounced timetable or date-only exam', () => {
    expect(detectPlanConflicts([
      row('a','course-a',{dayOfWeek:'',startTime:'',endTime:'',examDate:'۱۴۰۵/۱۰/۲۱'}),
      row('b','course-b',{dayOfWeek:'سه‌شنبه',startTime:'',endTime:'',examDate:'1405/10/21'}),
    ])).toEqual([]);
  });
  it('keeps alternative sections of the same course out of pairwise collision detection', () => {
    expect(detectPlanConflicts([row('a','one'),row('b','one')])).toEqual([]);
  });
});

describe('decorated local exam announcements', () => {
  it.each([
    '2026-04-10 - 08:15:30 - 09:00',
    '۲۰۲۶/۰۴/۱۰، ۰۸:۱۵:۰۰.۵ – ۰۹:۰۰',
    '2026-04-10 – 08:15-09:00',
    '2026-04-10 - 08:15 UTC - 09:00',
    '2026-04-10 - unavailable - 09:00',
    '2026-04-10 - 08:15 - 08:14',
    '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۰۹:۰۰',
  ])('does not turn a suffix or end time into the start: %s', (examDate) => {
    for (const other of ['2026-04-10T08:15', '2026-04-10T09:00']) {
      expect(detectPlanConflicts([
        row('a', 'course-a', { dayOfWeek: 'شنبه', examDate }),
        row('b', 'course-b', { dayOfWeek: 'یکشنبه', examDate: other }),
      ])).toEqual([]);
    }
  });

  it.each([
    '2026-04-10 - 08:15:00 - 09:00',
    '۱۴۰۵/۰۱/۲۱، ۰۸:۱۵ – ۰۹:۰۰',
    '2026-04-10-08:15',
  ])('uses the verified start of an unambiguous date and time: %s', (examDate) => {
    expect(detectPlanConflicts([
      row('a', 'course-a', { dayOfWeek: 'شنبه', examDate }),
      row('b', 'course-b', { dayOfWeek: 'یکشنبه', examDate: '2026-04-10T08:15' }),
    ])).toMatchObject([{ kind: 'EXAM', offeringIds: ['a', 'b'] }]);
  });
});

describe('announced exam date evidence', () => {
  it.each([
    '2026-04-10 09:00 - 10:00; 2026-04-11 09:00 - 10:00',
    '١٤٠٥/٠١/٢١، ٠٩:٠٠ یا ١٤٠٥/٠١/٢٢',
    '1405/01/21 – 1405/13/01',
    '2026/04-10 09:00',
  ])('does not choose a dated comparison from %s', (value) => {
    expect(normalizedExamDay(value)).toBeNull();
    expect(compareAnnouncedExams(value, '2026-04-10 09:30 - 10:30')).toBeNull();
  });
});
