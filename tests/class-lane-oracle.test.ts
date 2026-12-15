import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { CLASS_DAYS, HOUR_HEIGHT, placeTimedClasses } from '../src/components/FluidWeekTimetable';
import { timetableBlock } from '../src/components/timetable-block';

const minuteClock = (m: number) => [Math.floor(m / 60), m % 60].map(n => String(n).padStart(2, '0')).join(':');
const displayDigits = ['0123456789', '۰۱۲۳۴۵۶۷۸۹', '٠١٢٣٤٥٦٧٨٩'];
const format = (m: number, style: number) => minuteClock(m).replace(/\d/g, d => displayDigits[style][Number(d)]);
type Config = { id: string; start: number; end: number; day: number };

function componentMinutes(configs: Config[]) {
  // Compute occupied sets by integer minute, independently of sorter and lane rules.
  const active = new Map<string, Set<string>>();
  const groups = new Map<string, Set<string>>(configs.map(c => [c.id, new Set([c.id])]));
  for (const c of configs) for (let m = c.start; m < c.end; m++) {
    const key = c.day + '/' + m;
    const set = active.get(key) ?? new Set<string>();
    for (const id of set) {
      const both = new Set([...groups.get(id)!, ...groups.get(c.id)!]);
      for (const member of both) groups.set(member, both);
    }
    set.add(c.id);
    active.set(key, set);
  }
  const maxima = new Map<Set<string>,number>();
  for (const set of active.values()) {
    const group = groups.get(set.values().next().value!)!;
    maxima.set(group,Math.max(maxima.get(group) ?? 0,set.size));
  }
  return { active, groups, maxima };
}

function check(configs: Config[], style: number) {
  const oracle = componentMinutes(configs);
  const label = (day: number) => day === 3 && style > 0 ? 'سه شنبه' : CLASS_DAYS[day];
  const result = placeTimedClasses(configs.map(c => ({ id: c.id, title: c.id,
    day: label(c.day), start: format(c.start, style), end: format(c.end, (style + 1) % 3) })));
  const byId = new Map(result.map(r => [r.id, r]));
  assert.equal(byId.size, configs.length, 'all classes must have a unique result');
  // A direct assertion retains every minute while avoiding matcher allocation
  // for every success across the 1,440-case matrix.
  for (const [minute, set] of oracle.active) {
    const lanes = [...set].map(id => byId.get(id)!.lane);
    if (new Set(lanes).size !== lanes.length) {
      assert.fail(`Shared lane at ${minute} for classes ${[...set].join(', ')} (clock style ${style})`);
    }
  }
  configs.forEach(c => {
    const r = byId.get(c.id)!;
    const bounds = timetableBlock(r);
    assert.equal(r.lanes, oracle.maxima.get(oracle.groups.get(c.id)!), c.id + ': exact component lane count');
    assert(r.lane >= 0 && r.lane < r.lanes, c.id + ': lane index within the component');
    assert(bounds.height > 0, c.id + ': positive block height');
    assert(bounds.top + 1e-8 >= (c.start - 420) * HOUR_HEIGHT / 60, c.id + ': starts inside its interval');
    assert(bounds.top + bounds.height - 1e-8 <= (c.end - 420) * HOUR_HEIGHT / 60, c.id + ': ends inside its interval');
  });
}

describe('Independent weekly timetable lane contract', () => {
  it('matches exact minute-set oracle for sparse, adjacent, and nested slots', () => {
    let count = 0;
    for (let seed = 0; seed < 480; seed++) {
      const base = 420 + (seed * 23) % 640;
      const config: Config[] = Array.from({ length: 10 }, (_, i) => {
        const start = base + (seed % 2 === 0 ? i * (1 + seed % 5) : (i * 13 + seed * 11) % 32);
        const length = i % 3 === 0 ? 1 : 1 + (seed * 17 + 3 * i) % 79;
        return { id: 'group-' + i, day: (seed + i * (seed % 3)) % 7, start, end: start + length };
      });
      for (let style = 0; style < 3; style++) {
        check(style % 2 === 0 ? config : [...config].reverse(), style);
        count++;
      }
    }
    assert.equal(count, 1440);
  });
});
