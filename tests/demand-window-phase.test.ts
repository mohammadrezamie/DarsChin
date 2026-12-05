import { describe, expect, it } from 'vitest';
import { demandWindowPhase } from '../src/domain/course-demand';

describe('demand response window presentation', () => {
  const startsAt = '2026-12-05T15:00:00+03:30';
  const endsAt = '2026-12-05T11:31:00Z';
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const open = { status:'OPEN', startsAt, endsAt } as const;

  it('uses instant order and keeps both boundary instants active', () => {
    expect(demandWindowPhase(open, start - 1)).toBe('upcoming');
    expect(demandWindowPhase(open, start)).toBe('active');
    expect(demandWindowPhase(open, end)).toBe('active');
    expect(demandWindowPhase(open, end + 1)).toBe('expired');
  });

  it('preserves lifecycle priority and supports optional bounds', () => {
    expect(demandWindowPhase({ ...open, status:'DRAFT' }, end + 1)).toBe('draft');
    expect(demandWindowPhase({ ...open, status:'CLOSED' }, start - 1)).toBe('closed');
    expect(demandWindowPhase({ ...open, status:'ARCHIVED' }, start)).toBe('archived');
    expect(demandWindowPhase({ status:'OPEN' }, start)).toBe('active');
    expect(demandWindowPhase({ status:'OPEN', startsAt }, start - 1)).toBe('upcoming');
    expect(demandWindowPhase({ status:'OPEN', endsAt }, end + 1)).toBe('expired');
  });

  it('does not advertise a malformed or inverted window as active', () => {
    expect(demandWindowPhase({ ...open, startsAt:'not-a-date' }, start)).toBe('unavailable');
    expect(demandWindowPhase({ ...open, endsAt:startsAt }, start)).toBe('unavailable');
  });
});
