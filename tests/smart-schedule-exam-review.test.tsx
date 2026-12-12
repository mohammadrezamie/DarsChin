import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SmartScheduleBuilder } from '../src/components/SmartScheduleBuilder';
import type { CourseEligibilityResult } from '../src/types';

// SSR cannot click Generate. Seed only its initially null state, then run
// the component and the real bounded scheduler against each fixture.
const state = vi.hoisted(() => ({ wishlist: [] as string[] }));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: ((initial: unknown) => actual.useState(initial === null
      ? { kind: 'local', wishlistScope: JSON.stringify(state.wishlist) }
      : initial)) as typeof actual.useState,
  };
});

const group = (id: string, courseName: string, dayOfWeek: string, examDate: string) => ({
  offeringId: id, courseId: id, courseName, dayOfWeek, examDate,
  startTime: '08:00', endTime: '09:00', overallStatus: 'AVAILABLE',
  groupCode: id, canSelect: true, isEligible: true,
} as CourseEligibilityResult);

const render = (wishlist: string[], selected: string[], evaluations: CourseEligibilityResult[]) => {
  state.wishlist = wishlist;
  const onApply = vi.fn(async () => true);
  const html = renderToStaticMarkup(<SmartScheduleBuilder chosenCourseIds={wishlist}
    coursePriorities={[]} selectedOfferingIds={selected} evaluations={evaluations}
    offeringPriorities={{}} busy={false} onApply={onApply} />);
  expect(onApply).not.toHaveBeenCalled();
  return html;
};

const descriptionIds = (html: string) =>
  (/\baria-describedby="([^"]*)"[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)? اعمال این ترکیب در برنامه من<\/button>/.exec(html)?.[1] ?? '').split(/\s+/).filter(Boolean);

describe('announced exam evidence in the smart scheduler', () => {
  it('describes a confirmed overlap between retained exams without claiming equal starts', () => {
    const html = render(['choice'], ['first', 'second'], [
      group('first', 'First retained', 'شنبه', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰'),
      group('second', 'Second retained', 'یکشنبه', '2026-04-10 10:00 - 11:00'),
      group('choice', 'Wishlist course', 'دوشنبه', '2026-04-11T09:00'),
    ]);
    expect(html).toContain('تداخل ساعت امتحان: First retained و Second retained');
    expect(html).not.toContain('شروع هم‌زمان امتحان');
    expect(html).not.toContain('اعمال این ترکیب در برنامه من');
  });

  it('attaches both missing-clock and same-day evidence to confirmation', () => {
    const html = render(['first','second'], [], [
      group('first', 'Date only', 'شنبه', '۱۴۰۵/۰۱/۲۱'),
      group('second', 'Known clock', 'یکشنبه', '2026-04-10T09:00'),
    ]);
    const ids = descriptionIds(html);
    expect(ids).toHaveLength(3);
    expect(ids).toContainEqual(expect.stringContaining('-exam-end-review-'));
    expect(ids).toContainEqual(expect.stringContaining('-exam-time-review-'));
    expect(ids).toContainEqual(expect.stringContaining('-exam-review-'));
    for (const id of ids) expect(html).toContain('id="' + id + '"');
    expect(html).toContain('نبود تداخل امتحان‌های مشخص‌شده تأیید نشده است');
  });

  it('describes a retained group with an unverified exam even on a different day', () => {
    const html = render(['choice'], ['retained'], [
      group('retained', 'Retained on a different day', 'شنبه', '2026-04-10'),
      group('choice', 'Wishlist course', 'یکشنبه', '2026-04-11T09:00'),
    ]);
    const ids = descriptionIds(html);
    expect(ids).toContainEqual(expect.stringContaining('-kept-time-review'));
    expect(ids.some(id => id.includes('-exam-review-'))).toBe(false);
    for (const id of ids) expect(html).toContain('id="' + id + '"');
  });

  it('describes missing exam ends on suggested and retained groups without inventing a clash', () => {
    const html = render(['choice', 'complete'], ['retained'], [
      group('retained', 'Retained start only', 'شنبه', '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰'),
      group('choice', 'Suggested start only', 'یکشنبه', '2026-04-11T09:00'),
      group('complete', 'Complete interval', 'دوشنبه', '2026-04-11 08:00 - 09:00'),
    ]);
    const ids = descriptionIds(html);
    const id = ids.find(value => value.includes('-exam-end-review-'));
    expect(id).toBeTruthy();
    const advisory = new RegExp('id="' + id + '"[^>]*>([\\s\\S]*?)</p>').exec(html)?.[1];
    expect(advisory).toContain('Retained start only');
    expect(advisory).toContain('Suggested start only');
    expect(advisory).not.toContain('Complete interval');
    expect(html).not.toContain('امتحان‌های هم‌روز نیاز به بررسی دارند');
    expect(html).not.toContain('زمان شروع امتحان قابل بررسی نیست');
  });

  it('preserves adjacent verified exams without either advisory', () => {
    const html = render(['first','second'], [], [
      group('first', 'First', 'شنبه', '1405/01/21 09:00 - 10:30'),
      group('second', 'Second', 'یکشنبه', '2026-04-10 10:30 - 11:00'),
    ]);
    expect(html).toContain('اعمال این ترکیب در برنامه من');
    expect(descriptionIds(html)).toEqual([]);
    expect(html).not.toContain('نبود تداخل امتحان‌های مشخص‌شده');
    expect(html).not.toContain('امتحان‌های هم‌روز نیاز به بررسی دارند');
  });
});
