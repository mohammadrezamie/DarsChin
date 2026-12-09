import { describe, expect, it } from 'vitest';
import { suggestSmartSchedules, type ScheduleCriterion } from '../src/domain/smart-schedule';
import type { CourseEligibilityResult } from '../src/types';

const days = ['شنبه', 'یکشنبه', 'دوشنبه'] as const;
type Fixture = { id: string; course: string; day: number; start: number; end: number; rank: number };
const clock = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
const evaluation = (f: Fixture): CourseEligibilityResult => ({
  offeringId: f.id, courseId: f.course, courseCode: f.course, courseName: f.course,
  instructor: f.id, groupCode: f.id, dayOfWeek: days[f.day],
  startTime: clock(f.start), endTime: clock(f.end), canSelect: true,
  isEligible: true, overallStatus: 'AVAILABLE',
} as CourseEligibilityResult);

const compare = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};
function score(rows: Fixture[], criterion: ScheduleCriterion) {
  const attendance = new Set(rows.map(r => r.day)).size;
  const preference = rows.reduce((sum, r) => sum + r.rank, 0);
  let gaps = 0;
  for (let day = 0; day < days.length; day++) {
    const ordered = rows.filter(r => r.day === day).sort((a, b) => a.start - b.start);
    for (let i = 1; i < ordered.length; i++) gaps += ordered[i].start - ordered[i - 1].end;
  }
  return { attendance, preference, gaps,
    rank: criterion === 'fewest-days' ? [attendance, gaps, preference] : [preference * 300 + attendance * 130 + gaps / 4] };
}

// Deliberately independent: enumerate the Cartesian product; no production
// conflict parser, sorting helper, incremental gap calculation or beam pruning.
function exact(groups: Fixture[][], cap: number, criterion: ScheduleCriterion) {
  const candidates: Array<{ ids: string[]; metrics: ReturnType<typeof score> }> = [];
  function visit(index: number, rows: Fixture[]) {
    if (index < groups.length) {
      for (const row of groups[index]) visit(index + 1, [...rows, row]);
      return;
    }
    if (new Set(rows.map(r => r.day)).size > cap) return;
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j];
      if (a.day === b.day && a.start < b.end && b.start < a.end) return;
    }
    candidates.push({ ids: rows.map(r => r.id), metrics: score(rows, criterion) });
  }
  visit(0, []);
  return candidates.sort((a, b) => compare(a.metrics.rank, b.metrics.rank));
}
function solve(groups: Fixture[][], cap: 1 | 2 | 3, criterion: ScheduleCriterion, beamWidth = 180) {
  const courses = groups.map(group => group[0].course);
  return suggestSmartSchedules({
    chosenCourseIds: courses, coursePriorities: courses, evaluations: groups.flat().map(evaluation),
    offeringPriorities: Object.fromEntries(groups.map(group => [
      group[0].course, [...group].sort((a, b) => a.rank - b.rank).map(r => r.id),
    ])),
    maxDays: cap, criterion, beamWidth,
  });
}
function fixture(seed: number): Fixture[][] {
  let state = seed >>> 0;
  const random = (n: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return (state >>> 16) % n; };
  return Array.from({ length: 2 + seed % 3 }, (_, i) => {
    const offset = random(3);
    return Array.from({ length: 3 }, (_, j) => {
      const start = 480 + random(8) * 30;
      return { id: 'group-' + i + '-' + j, course: 'course-' + i, day: random(3),
        start, end: start + 30 + random(3) * 30, rank: (j + offset) % 3 };
    });
  });
}

describe('independent exact schedule oracle on small known-class fixtures', () => {
  it.each(Array.from({ length: 64 }, (_, i) => i + 1))('matches exhaustive objectives for deterministic seed %i', seed => {
    const groups = fixture(seed);
    for (const cap of [1, 2, 3] as const) for (const criterion of ['fewest-days', 'my-teachers'] as const) {
      const reference = exact(groups, cap, criterion);
      const actual = solve(groups, cap, criterion);
      expect(actual.approximate).toBe(false); // at most 3^4 = 81 combinations
      expect(actual.options).toHaveLength(Math.min(3, reference.length));
      const byIds = new Map(reference.map(row => [JSON.stringify(row.ids), row.metrics]));
      const seen = new Set<string>();
      const ranks = actual.options.map(option => {
        const key = JSON.stringify(option.offeringIds);
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        const metrics = byIds.get(key);
        expect(metrics).toBeDefined();
        expect(option.days.length).toBe(metrics!.attendance);
        expect(option.gapsMinutes).toBe(metrics!.gaps);
        expect(option.preferencePenalty).toBe(metrics!.preference);
        return metrics!.rank;
      });
      // Ties may return different equally optimal groups; compare objective vectors.
      expect(ranks).toEqual(reference.slice(0, 3).map(row => row.metrics.rank));
    }
  });

  it('distinguishes a truncated search from proven infeasibility', () => {
    const groups: Fixture[][] = [
      [{ id: 'a0', course: 'a', day: 0, start: 480, end: 600, rank: 0 },
       { id: 'a1', course: 'a', day: 1, start: 480, end: 600, rank: 1 }],
      [{ id: 'b0', course: 'b', day: 0, start: 480, end: 540, rank: 0 },
       { id: 'b1', course: 'b', day: 0, start: 540, end: 600, rank: 1 }],
    ];
    expect(exact(groups, 2, 'fewest-days')).toHaveLength(2);
    expect(solve(groups, 2, 'fewest-days', 180).options).toHaveLength(2);
    const narrow = solve(groups, 2, 'fewest-days', 1);
    expect(narrow.options).toEqual([]);
    expect(narrow.approximate).toBe(true);
    // All choices are on two distinct days: the one-day cap really is impossible.
    expect(exact(groups, 1, 'fewest-days')).toHaveLength(0);
    expect(solve(groups, 1, 'fewest-days', 180)).toMatchObject({ options: [], approximate: false });
  });
});
