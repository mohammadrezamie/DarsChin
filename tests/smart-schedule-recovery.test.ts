import { describe, expect, it } from 'vitest';
import { suggestSmartSchedules, type ScheduleCriterion } from '../src/domain/smart-schedule';
import type { CourseEligibilityResult } from '../src/types';

type Scenario = 'ordinary' | 'exam-unknown' | 'exam-clash' | 'retained-clash' | 'credit-block';
const saturday = 'شنبه';
const sunday = 'یکشنبه';
const clock = (minute: number) => [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');

function row(
  courseId: string, offeringId: string, start: number, end: number, examDate?: string, dayOfWeek = saturday,
): CourseEligibilityResult {
  return {
    courseId, offeringId, courseCode: courseId, courseName: courseId, instructor: offeringId,
    groupCode: offeringId, dayOfWeek, startTime: clock(start), endTime: clock(end), examDate,
    overallStatus: 'AVAILABLE', canSelect: true, isEligible: true, units: 2, isExtraUnit: false,
  } as CourseEligibilityResult;
}

function fixture(n: number, criterion: ScheduleCriterion, scenario: Scenario = 'ordinary') {
  const ranges = [[480, 600], [660, 720], [720, 780], [480, 540]];
  const chosenCourseIds = ranges.map((_, i) => 'c' + i);
  const groups = ranges.map(([start, end], i) => Array.from({ length: n }, (_, j) => {
    const course = chosenCourseIds[i];
    const id = course + '-' + String(j).padStart(3, '0');
    if (i === 0 && j === n - 1) {
      const exam = scenario === 'exam-unknown' ? '۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰'
        : scenario === 'exam-clash' ? '۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰ - ۰۹:۰۰' : undefined;
      return row(course, id, 420, 480, exam);
    }
    const exam = i === 3 && (scenario === 'exam-unknown' || scenario === 'exam-clash')
      ? '2026-04-10 08:30 - 09:30' : undefined;
    return row(course, id, start, end, exam);
  }));
  const keep = scenario === 'retained-clash'
    ? row('outside', 'kept', 420, 480)
    : row('outside', 'kept', 800, 900, '2026-04-11 08:00', sunday);
  const props = {
    chosenCourseIds, coursePriorities: chosenCourseIds, evaluations: [...groups.flat(), keep],
    offeringPriorities: { c0: groups[0].map(r => r.offeringId) },
    maxDays: 1 as const, criterion, selectedOfferingIds: [keep.offeringId],
    academicMaxUnits: scenario === 'credit-block' ? 6 : 20,
  };
  return { props, witness: groups[0].at(-1)!.offeringId };
}

describe('bounded witness after a truncated empty student search', () => {
  const cases = [6, 8, 12, 30, 70].flatMap(n => (['fewest-days', 'my-teachers'] as const).map(c => [n, c] as const));
  it.each(cases)('recovers one feasible witness for %i groups under %s', (n, criterion) => {
    const { props, witness } = fixture(n, criterion);
    // All preferred groups of c0 clash with every group of c3 in numeric class
    // time. The sole compatible c0 group ends exactly when c3 starts.
    expect(suggestSmartSchedules({ ...props, beamWidth: 180 })).toMatchObject({ options: [], approximate: true });
    const result = suggestSmartSchedules(props);
    expect(result).toEqual(suggestSmartSchedules(props));
    expect(result.approximate).toBe(true);
    expect(result.options).toHaveLength(1);
    expect(result.options[0]).toMatchObject({
      days: [saturday], wholePlanDays: [saturday, sunday], gapsMinutes: 120, preferencePenalty: n - 1,
    });
    expect(result.options[0].offeringIds).toEqual([witness, 'c1-000', 'c2-000', 'c3-000']);
  });

  it('keeps same-day exam uncertainty and a retained missing end', () => {
    const { props, witness } = fixture(12, 'fewest-days', 'exam-unknown');
    const result = suggestSmartSchedules(props);
    expect(result.options).toHaveLength(1);
    const option = result.options[0];
    expect(option.examEndsToVerify.map(row => row.offeringId)).toEqual([witness, 'kept']);
    expect(option.unverifiedExamPairs).toContainEqual(expect.objectContaining({ offeringIds: [witness, 'c3-000'] }));
  });

  it.each(['exam-clash', 'retained-clash', 'credit-block'] as const)('does not weaken %s', scenario => {
    const { props } = fixture(12, 'fewest-days', scenario);
    const outcome = suggestSmartSchedules(props);
    expect(outcome).toEqual(suggestSmartSchedules({ ...props, beamWidth: 180 }));
    expect(outcome.options).toEqual([]);
    if (scenario === 'credit-block') expect(outcome.creditLimitBlock).toEqual({ totalUnits: 10, maxUnits: 6 });
  });

  it('does not claim infeasibility after exhausting the bounded witness search', () => {
    const chosenCourseIds = Array.from({ length: 9 }, (_, i) => 'p' + i);
    const evaluations = chosenCourseIds.flatMap(course => Array.from({ length: 8 }, (_, j) =>
      row(course, course + '-' + j, 480 + j * 30, 510 + j * 30)));
    const outcome = suggestSmartSchedules({
      chosenCourseIds, coursePriorities: chosenCourseIds, evaluations, offeringPriorities: {},
      maxDays: 1, criterion: 'fewest-days',
    });
    expect(outcome).toMatchObject({ options: [], approximate: true });
  });

  it('keeps the existing empty result outside the fallback offering limit', () => {
    const { props } = fixture(121, 'fewest-days');
    const outcome = suggestSmartSchedules(props);
    expect(outcome).toMatchObject({ options: [], approximate: true });
  });
});
