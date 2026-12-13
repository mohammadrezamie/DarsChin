import { describe, expect, it } from 'vitest';
import { suggestSmartSchedules, type ScheduleCriterion } from '../src/domain/smart-schedule';
import type { CourseEligibilityResult } from '../src/types';

type Session = { day: number; start: number; end: number };
type Exam = { day: number; start: number | null; end: number | null; jalali: boolean };
type Row = { id: string; course: string; session: Session | null; exam: Exam; units: number; extra: boolean; rank: number };

const days = ['شنبه', 'یکشنبه', 'دوشنبه'] as const;
const dates = [
  ['2026-04-10', '۱۴۰۵/۰۱/۲۱'],
  ['2026-04-11', '۱۴۰۵/۰۱/۲۲'],
] as const;
const time = (minute: number) => [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
const localDigits = (text: string) => text.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
function evaluation(row: Row): CourseEligibilityResult {
  const { exam, session } = row;
  const raw = dates[exam.day][Number(exam.jalali)]
    + (exam.start === null ? '' : ' ' + time(exam.start))
    + (exam.end === null ? '' : ' - ' + time(exam.end));
  return {
    offeringId: row.id, courseId: row.course, courseCode: row.course, courseName: row.course,
    instructor: row.id, groupCode: row.id,
    dayOfWeek: session ? days[session.day] : undefined,
    startTime: session ? time(session.start) : undefined, endTime: session ? time(session.end) : undefined,
    examDate: exam.jalali ? localDigits(raw) : raw, units: row.units, isExtraUnit: row.extra,
    canSelect: true, isEligible: true, overallStatus: 'AVAILABLE',
  } as CourseEligibilityResult;
}

const pairKey = (a: Row, b: Row) => [a.id, b.id].sort().join('/');
const keys = (rows: Row[]) => rows.map(row => row.id).sort();
function relations(rows: Row[]) {
  let blocked = false;
  const unknownPairs: string[] = [];
  for (const [index, a] of rows.entries()) for (const b of rows.slice(index + 1)) {
    const x = a.session, y = b.session;
    if (x && y && x.day === y.day && Math.max(x.start, y.start) < Math.min(x.end, y.end)) blocked = true;
    if (a.exam.day !== b.exam.day) continue;
    const [early, late] = [a.exam, b.exam].sort((first, second) => (first.start ?? -1) - (second.start ?? -1));
    if (early.start === null || late.start === null) unknownPairs.push(pairKey(a, b));
    else if (early.start === late.start) blocked = true;
    else if (early.end === null) unknownPairs.push(pairKey(a, b));
    else if (late.start < early.end) blocked = true;
  }
  return { blocked, unknownPairs: unknownPairs.sort() };
}

function candidate(picked: Row[], retained: Row[], cap: number, criterion: ScheduleCriterion) {
  const plan = [...picked, ...retained];
  const { blocked, unknownPairs } = relations(plan);
  const sessions = picked.map(row => row.session!);
  const attendance = [...new Set(sessions.map(session => session.day))].sort();
  if (blocked || attendance.length > cap) return null;
  let gaps = 0;
  for (const day of attendance) {
    const timeline = sessions.filter(session => session.day === day).sort((a, b) => a.start - b.start);
    gaps += timeline.slice(1).reduce((sum, session, i) => sum + session.start - timeline[i].end, 0);
  }
  const penalty = picked.reduce((sum, r) => sum + r.rank, 0);
  const rank = criterion === 'fewest-days' ? [attendance.length, gaps, penalty] : [300 * penalty + 130 * attendance.length + gaps / 4];
  return { ids: picked.map(row => row.id), rank, gaps, penalty, attendance: attendance.map(day => days[day]), unknownPairs,
    wholePlan: retained.some(row => row.session === null) ? null
      : [...new Set(plan.map(row => row.session!.day))].sort().map(day => days[day]),
    startsUnknown: keys(picked.filter(row => row.exam.start === null)),
    endsUnknown: keys(plan.filter(row => row.exam.start !== null && row.exam.end === null)),
  };
}

function fixture(seed: number) {
  let state = seed;
  const random = (n: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return (state >>> 16) % n; };
  const make = (course: string, rank: number, units: number, extra: boolean, retained = false): Row => {
    const classStart = 480 + random(5) * 30;
    const examStart = 480 + random(5) * 30;
    const examFormat = random(5);
    const session = { day: random(3), start: classStart, end: classStart + 30 + random(3) * 30 };
    return {
      course, rank, units, extra, id: course + '-' + rank,
      session: retained && seed % 4 === 0 ? null : session,
      exam: { day: random(2), start: examFormat === 0 ? null : examStart,
        end: examFormat < 3 ? null : examStart + 30 + random(3) * 30, jalali: rank % 2 === 0 },
    };
  };
  const chosen = ['a', 'b', 'c'];
  const groups = chosen.map((course, i) => [0, 1, 2].map(rank => make(course, rank, i + 1, i === 2 && seed % 2 === 0)));
  const retained = [make('saved', seed % 2, 2, seed % 3 === 0, true)];
  return { chosen, groups, retained };
}

describe('independent exact schedule oracle with retained rows and mixed exam calendars', () => {
  it.each(Array.from({ length: 64 }, (_, i) => i + 1))('matches exhaustive feasibility, ranking and review for seed %i', seed => {
    const { chosen, groups, retained } = fixture(seed);
    const evaluations = [...groups.flat(), ...retained].reverse().map(evaluation);
    // Swapping a wishlist course replaces its old section. Only the unrelated saved row remains.
    const selectedOfferingIds = [groups[0][2].id, retained[0].id];
    const offeringPriorities = Object.fromEntries(groups.map(group => [group[0].course, group.map(row => row.id)]));
    for (const cap of [1, 2, 3] as const) for (const criterion of ['fewest-days', 'my-teachers'] as const) {
      for (const maxUnits of [4, 20]) {
        const input = { chosenCourseIds: chosen, coursePriorities: chosen, evaluations, offeringPriorities,
          selectedOfferingIds, maxDays: cap, criterion, academicMaxUnits: maxUnits };
        const actual = suggestSmartSchedules(input);
        const total = [...groups.map(group => group[0]), ...retained].reduce((sum, row) => sum + (row.extra ? 0 : row.units), 0);
        const eachCourseHasCompatibleRow = groups.every(group => group.some(row => !relations([row, ...retained]).blocked));
        if (total > maxUnits && eachCourseHasCompatibleRow) {
          expect(actual.creditLimitBlock).toEqual({ totalUnits: total, maxUnits });
        } else {
          expect(actual.creditLimitBlock).toBeNull();
        }
        const exhaustive = total > maxUnits ? [] : groups[0].flatMap(a => groups[1].flatMap(b =>
          groups[2].flatMap(c => candidate([a, b, c], retained, cap, criterion) ?? [])));
        exhaustive.sort((a, b) => a.rank.reduce((order, value, i) => order || value - b.rank[i], 0));
        expect(actual.approximate).toBe(false);
        expect(actual.options).toHaveLength(Math.min(3, exhaustive.length));
        expect(new Set(actual.options.map(option => option.offeringIds.join('/'))).size).toBe(actual.options.length);
        const ranks = actual.options.map(option => {
          const expected = exhaustive.find(item => item.ids.join('/') === option.offeringIds.join('/'));
          expect(expected).toBeDefined();
          expect(option.days).toEqual(expected!.attendance);
          expect(option.wholePlanDays).toEqual(expected!.wholePlan);
          expect(option.preferencePenalty).toBe(expected!.penalty);
          expect(option.gapsMinutes).toBe(expected!.gaps);
          expect(option.unverifiedExamOfferingIds.slice().sort()).toEqual(expected!.startsUnknown);
          expect(option.examEndsToVerify.map(row => row.offeringId).sort()).toEqual(expected!.endsUnknown);
          expect(option.unverifiedExamPairs.map(pair => pair.offeringIds.slice().sort().join('/')).sort()).toEqual(expected!.unknownPairs);
          return expected!.rank;
        });
        expect(ranks).toEqual(exhaustive.slice(0, 3).map(item => item.rank));
      }
    }
  });
});

describe('independent schedule oracle boundary cases', () => {
  const base: Row = {
    id: 'target', course: 'target', rank: 0, units: 3, extra: false,
    session: { day: 0, start: 480, end: 540 },
    exam: { day: 0, start: 480, end: 540, jalali: false },
  };
  const saved: Row = {
    ...base, id: 'saved', course: 'saved', units: 2,
    session: { day: 1, start: 480, end: 540 },
    exam: { day: 0, start: 540, end: null, jalali: true },
  };
  const input = {
    chosenCourseIds: ['target'], coursePriorities: ['target'], offeringPriorities: {},
    selectedOfferingIds: ['saved'], maxDays: 1, criterion: 'fewest-days',
  } as const;

  it.each([
    { facts: { start: 540, end: null }, label: 'touching exam intervals', expected: 'safe' },
    { facts: { start: 539, end: null }, label: 'one-minute overlap', expected: 'blocked' },
    { facts: { start: null, end: null }, label: 'announced date without a start', expected: 'review' },
    { facts: { start: 480, end: null }, label: 'equal starts with one missing end', expected: 'blocked' },
    { facts: { start: 450, end: null }, label: 'earlier start without an end', expected: 'review' },
    { facts: { day: 1, start: 480, end: 540 }, label: 'equal times on distinct dates', expected: 'safe' },
  ])('distinguishes $label', ({ facts, expected }) => {
    const row = { ...saved, exam: { ...saved.exam, ...facts } };
    const exact = candidate([base], [row], 1, 'fewest-days');
    expect(exact === null ? 'blocked' : exact.unknownPairs.length ? 'review' : 'safe').toBe(expected);
    const result = suggestSmartSchedules({ ...input, evaluations: [evaluation(base), evaluation(row)] });
    expect(result.approximate).toBe(false);
    expect(result.options).toHaveLength(exact ? 1 : 0);
    if (exact) {
      expect(result.options[0].unverifiedExamPairs.map(item => item.offeringIds.slice().sort().join('/'))).toEqual(exact.unknownPairs);
      expect(result.options[0].wholePlanDays).toEqual(exact.wholePlan);
    }
  });

  it('does not silently drop a saved group that is absent from the report', () => {
    expect(suggestSmartSchedules({ ...input, evaluations: [evaluation(base)] })).toMatchObject({
      options: [], unverifiedSavedOfferingIds: ['saved'], approximate: false,
    });
  });

  it('does not claim a confirmed credit block when candidate units disagree', () => {
    const alternative = { ...base, id: 'alternative', units: 1 };
    const result = suggestSmartSchedules({ ...input, evaluations: [base, saved, alternative].map(evaluation), academicMaxUnits: 4 });
    expect(result.creditLimitBlock).toBeNull();
    expect(result.options.flatMap(option => option.offeringIds).sort()).toEqual(['alternative', 'target']);
  });

  it('does not propose replacing either saved group when the retained groups clash', () => {
    const other = { ...saved, id: 'other', course: 'other' };
    const result = suggestSmartSchedules({ ...input, selectedOfferingIds: ['saved', 'other'], evaluations: [base, saved, other].map(evaluation) });
    expect(result.options).toEqual([]);
    expect(result.retainedConflicts.map(conflict => conflict.kind).sort()).toEqual(['CLASS', 'EXAM']);
  });
});
