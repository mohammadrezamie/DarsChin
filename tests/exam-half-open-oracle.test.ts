import { describe, expect, it } from 'vitest';
import { compareAnnouncedExams } from '../src/domain/plan-conflicts';

const clock = (minute: number) => [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
const variants = [
  (start: string, end: string) => '1405/01/21 - ' + start + ' - ' + end,
  (start: string, end: string) => ('1405/01/21، ' + start + ' – ' + end).replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[Number(c)]),
  (start: string, end: string) => '2026-04-10 - ' + start + ' - ' + end,
];
describe('Independent half-open exam oracle', () => {
  it('matches occupied integer minutes across writing systems and equivalent dates', () => {
    const grid = [0, 1, 479, 480, 481, 719, 720, 721, 1438, 1439];
    const intervals = grid.flatMap((s, i) => grid.slice(i + 1).map((e) => [s, e] as const));
    const occupied = ([s, e]: readonly [number, number]) => new Set(Array.from({ length: e - s }, (_, i) => s + i));
    for (const [i, a] of intervals.entries()) for (const [j, b] of intervals.entries()) {
      const occupiedA = occupied(a);
      const expected = [...occupied(b)].some((min) => occupiedA.has(min)) ? 'overlap' : 'separate';
      const left = variants[i % variants.length](clock(a[0]), clock(a[1]));
      const right = variants[j % variants.length](clock(b[0]), clock(b[1]));
      expect(compareAnnouncedExams(left, right)?.relation, left + ' / ' + right).toBe(expected);
      expect(compareAnnouncedExams(right, left)?.relation, right + ' / ' + left).toBe(expected);
    }
  });
});
