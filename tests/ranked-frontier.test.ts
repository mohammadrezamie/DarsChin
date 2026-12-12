import { describe, expect, it } from 'vitest';
import { createRankedFrontier } from '../src/domain/ranked-frontier';

describe('bounded stable schedule frontier', () => {
  it('matches full stable sorting across ties, capacities and ranking shapes', () => {
    let seed = 70583;
    const random = (bound: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 8) % bound;
    };
    for (let trial = 0; trial < 72; trial += 1) {
      const rows = Array.from({ length: 1 + random(600) }, (_, index) => ({
        index, classDays: random(5), gaps: random(3), preference: random(4),
      }));
      for (const compare of [
        (a: typeof rows[number], b: typeof rows[number]) => a.classDays - b.classDays || a.gaps - b.gaps || a.preference - b.preference,
        (a: typeof rows[number], b: typeof rows[number]) => a.preference * 300 + a.classDays * 130 + a.gaps / 4 -
          (b.preference * 300 + b.classDays * 130 + b.gaps / 4),
        () => 0,
      ]) {
        for (const capacity of [0, 1, 2, 7, 180, 400, rows.length]) {
          const frontier = createRankedFrontier(capacity, compare);
          rows.forEach(row => frontier.add(row));
          expect(frontier.finish()).toEqual({ values: rows.slice().sort(compare).slice(0, capacity), pruned: rows.length > capacity });
        }
      }
    }
  });

  it('does not report pruning for an empty layer', () => {
    expect(createRankedFrontier<number>(7, (a, b) => a - b).finish()).toEqual({ values: [], pruned: false });
  });
});
