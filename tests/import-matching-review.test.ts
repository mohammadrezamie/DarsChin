import { describe, expect, it } from 'vitest';
import type { Course } from '../src/types';
import { parseRawInput, processImportPayload } from '../src/domain/import-validator';
import { processImportSchema } from '../server/schemas/imports';
import { reconcileSyncRecords } from '../server/sync/reconciliation';

const course: Course = {
  id: 'math-2', name: 'ریاضی عمومی ۲', code: 'M-102',
  units: 3, category: 'پایه', active: true,
};
const row = (overrides: Record<string, unknown> = {}) => ({
  courseCode: 'M-102', courseName: 'ریاضی عمومی ۲',
  group: '01', instructor: 'مدرس نمونه',
  day: 'شنبه', startTime: '۰۸:۰۰', endTime: '۱۰:۰۰',
  capacity: 35, availableCapacity: 13,
  ...overrides,
});
const process = (rows: unknown[], catalog = [course]) =>
  processImportPayload({ records: rows }, 'batch-fixture', 'term-1', 'campus-1', catalog);

describe('Educationalyar import: strict matching and human review', () => {
  it('accepts JSON objects, arrays and CSV as bounded import payloads', () => {
    for (const payload of [{ records: [row()] }, [row()], 'code,name\nM-102,ریاضی عمومی ۲']) {
      expect(processImportSchema.safeParse({ payload }).success).toBe(true);
    }
    expect(processImportSchema.safeParse({ payload: null }).success).toBe(false);
    expect(processImportSchema.safeParse({ payload: '' }).success).toBe(false);
  });

  it('validates raw text without removing line endings or empty edge fields', () => {
    const payload = '\uFEFF\tریاضی عمومی ۲\t01\r\nM-102\tریاضی عمومی ۲\t02\t';
    expect(processImportSchema.parse({ payload }).payload).toBe(payload);
    expect(processImportSchema.safeParse({ payload: ' \t\r\n\uFEFF' }).success).toBe(false);
    expect(processImportSchema.safeParse({ payload: 'x' + ' '.repeat(1_900_000) }).success).toBe(false);
  });

  it('matches one verified code/title combination and preserves real source time and capacity', () => {
    const result = process([row()]);
    expect(result.matchedCount).toBe(1);
    expect(result.reviewCount).toBe(0);
    expect(result.preparedOfferings).toHaveLength(1);
    expect(result.preparedOfferings[0]).toMatchObject({
      courseId: 'math-2', groupCode: '01', dayOfWeek: 'شنبه',
      startTime: '08:00', endTime: '10:00', capacity: 35,
      enrolledCount: 22, enrolledCountKnown: true,
    });
  });

  it('reads explicit Persian CSV columns without confusing course and instructor names', () => {
    const csv = [
      'کد درس,نام درس,گروه,نام استاد,روز,ساعت,ظرفیت,ظرفیت باقیمانده',
      'M-102,ریاضی عمومی ۲,03,مدرس آزمایشی,سه‌شنبه,۰۹:۰۰ - ۱۱:۰۰,۳۵,۱۲',
    ].join('\n');
    const parsed = parseRawInput(csv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      courseCode: 'M-102', courseName: 'ریاضی عمومی ۲',
      instructor: 'مدرس آزمایشی', day: 'سه‌شنبه',
      startTime: '۰۹:۰۰', endTime: '۱۱:۰۰',
      capacity: 35, availableCapacity: 12,
    });
    const result = processImportPayload(csv, 'csv-batch', 'term-1', 'campus-1', [course]);
    expect(result.matchedCount).toBe(1);
    expect(result.preparedOfferings[0]).toMatchObject({
      groupCode: '03', instructor: 'مدرس آزمایشی',
      dayOfWeek: 'سه‌شنبه', startTime: '09:00',
      endTime: '11:00', capacity: 35,
      enrolledCountKnown: true, enrolledCount: 23,
    });
  });

  it.each([',', ';', '\t'])('retains the first positional row when its title resembles a header (%j)', separator => {
    const title = 'برنامه‌نویسی پیشرفته';
    const rows = [
      ['M-102', title, '01', 'مدرس نمونه', 'شنبه', '۰۸:۰۰ - ۱۰:۰۰', '۳۵', '۱۲'],
      ['M-102', title, '02', 'مدرس نمونه', 'یکشنبه', '۰۹:۰۰ - ۱۱:۰۰', '۲۵', '۹'],
    ];
    const payload = '\uFEFF\t\r\n' + rows.map(row => row.join(separator)).join('\r\n');
    expect(parseRawInput(payload).map(row => [row.courseCode, row.courseName, row.group])).toEqual([
      ['M-102', title, '01'], ['M-102', title, '02'],
    ]);
    const result = processImportPayload(payload, 'batch-fixture', 'term-1', 'campus-1', [{ ...course, name: title }]);
    expect(result.totalRecords).toBe(2);
    expect(result.matchedCount).toBe(2);
    expect(result.preparedOfferings.map(row => [row.groupCode, row.capacity, row.enrolledCount]))
      .toEqual([['01', 35, 23], ['02', 25, 16]]);
  });

  it('retains an empty first TSV column instead of shifting the row', () => {
    const payload = '\uFEFF\tبرنامه‌نویسی پیشرفته\t07\tمدرس نمونه\tشنبه\t۰۸:۰۰ - ۱۰:۰۰\t۳۰';
    expect(parseRawInput(payload)).toEqual([expect.objectContaining({
      courseCode: '', courseName: 'برنامه‌نویسی پیشرفته', group: '07', instructor: 'مدرس نمونه',
      day: 'شنبه', startTime: '۰۸:۰۰', endTime: '۱۰:۰۰', capacity: 30,
    })]);
  });

  it('maps explicit reordered aliases and does not mistake unknown headings for identity columns', () => {
    const payload = 'کد دانشکده;Course_Name;Course Code;GROUP;Meeting Day;Start_Time;End_Time;Capacity\n' +
      'WRONG;برنامه‌نویسی پیشرفته;M-102;03;شنبه;08:00;09:00;31';
    expect(parseRawInput(payload)).toEqual([expect.objectContaining({
      courseCode: 'M-102', courseName: 'برنامه‌نویسی پیشرفته', group: '03',
      day: 'شنبه', startTime: '08:00', endTime: '09:00', capacity: 31,
    })]);
  });

  it.each(['code,Course Code,name', 'code,name,نام درس', 'code,name,group,Group Code'])
    ('does not select one of two explicit columns for the same field (%s)', header => {
      expect(parseRawInput(header + '\nM-102,WRONG,برنامه‌نویسی پیشرفته,01')).toEqual([]);
    });

  it('does not silently map unknown, ambiguous, or absent codes to the first similar title', () => {
    const unknown = process([row({ courseCode: 'NOT-EXISTING' })]);
    expect(unknown.preparedOfferings).toHaveLength(0);
    expect(unknown.importRecords[0].status).toBe('NEEDS_REVIEW');
    const noCode = process([row({ courseCode: '' })]);
    expect(noCode.preparedOfferings).toHaveLength(0);
    expect(noCode.importRecords[0].status).toBe('NEEDS_REVIEW');
    const collision = process([row()], [{ ...course }, { ...course, id: 'other-course' }]);
    expect(collision.preparedOfferings).toHaveLength(0);
    expect(collision.importRecords[0].status).toBe('NEEDS_REVIEW');
    const wrongTitle = process([row({ courseName: 'ریاضی عمومی ۱' })]);
    expect(wrongTitle.preparedOfferings).toHaveLength(0);
    expect(wrongTitle.importRecords[0].status).toBe('NEEDS_REVIEW');
  });

  it('does not automatically use a course alias restricted to another cohort or track', () => {
    const onlyScoped = {
      ...course, code: 'CANONICAL-102',
      courseCodes: [{
        code: 'M-102', entryYear: 1403,
        majorId: 'major-electrical', active: true,
      }],
    };
    const result = process([row()], [onlyScoped]);
    expect(result.matchedCount).toBe(0);
    expect(result.reviewCount).toBe(1);
    expect(result.importRecords[0].matchedCourseId).toBeNull();
  });

  it('never invents group, lecturer, class time, capacity or availability', () => {
    const raw = parseRawInput({ records: [{ courseCode: 'M-102', courseName: 'ریاضی عمومی ۲' }] });
    expect(raw[0]).toMatchObject({ group: '', instructor: '', day: '', startTime: '', endTime: '' });
    expect(raw[0].capacity).toBeUndefined();
    expect(raw[0].availableCapacity).toBeUndefined();
    expect(process(raw).importRecords[0].status).toBe('NEEDS_REVIEW');
    expect(process([row({ startTime: 'not-a-time' })]).matchedCount).toBe(0);
    expect(process([row({ capacity: null })]).matchedCount).toBe(0);
  });

  it('never labels missing available capacity as a confirmed free seat count', () => {
    const result = process([row({ availableCapacity: null })]);
    expect(result.matchedCount).toBe(1);
    expect(result.preparedOfferings[0]).toMatchObject({
      enrolledCount: 0, enrolledCountKnown: false,
    });
    expect(result.preparedOfferings[0].notes).toContain('نامعلوم');
  });

  it('refuses publication during sync when supplied code conflicts with its name', () => {
    const base = {
      course: { courseCode: 'WRONG', courseName: course.name },
      courseClass: { courseClassRef: 'CLASS-1234', group: '01',
        instructor: 'مدرس نمونه', schedule: 'شنبه 08:00 - 10:00', capacity: '35' },
    };
    const mismatch = reconcileSyncRecords({
      records: [base], termId: 'term-1', campusId: 'campus-1', courses: [course],
    });
    expect(mismatch.ok).toBe(false);
    expect(mismatch.offerings).toHaveLength(0);
    expect(mismatch.errors[0]).toContain('تطبیق یکتایی');
    const missingCode = reconcileSyncRecords({
      records: [{ ...base, course: { courseCode: '', courseName: course.name } }],
      termId: 'term-1', campusId: 'campus-1', courses: [course],
    });
    expect(missingCode.ok).toBe(false);
    expect(missingCode.offerings).toHaveLength(0);
  });
});
