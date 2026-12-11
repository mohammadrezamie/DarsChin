import { describe, expect, it, vi } from 'vitest';
import { demandCreateWindow, demandDraftWindowPatch, demandLocalMinute } from '../src/utils/demand-draft-window';

describe('demand draft window edits', () => {
  const saved = { startsAt: '2026-12-01T10:00:12.123Z', endsAt: '2026-12-01T10:00:55.999Z' };
  const initial = { startsAt: demandLocalMinute(saved.startsAt), endsAt: demandLocalMinute(saved.endsAt) };

  it('omits unchanged bounds even when exact instants share a displayed minute', () => {
    expect(initial.startsAt).toBe(initial.endsAt);
    expect(demandDraftWindowPatch(saved, initial, initial)).toEqual({});
  });

  it('does not reintroduce a stale value after a refresh changes a bound', () => {
    const refreshed = { ...saved, endsAt: '2026-12-02T10:00:00Z' };
    expect(demandDraftWindowPatch(refreshed, initial, initial)).toEqual({});
  });

  it('sends an explicit null only where an existing field was cleared', () => {
    expect(demandDraftWindowPatch(saved, initial, { ...initial, startsAt: '' })).toEqual({ startsAt: null });
    expect(demandDraftWindowPatch({}, { startsAt: '', endsAt: '' }, { startsAt: '', endsAt: '' })).toEqual({});
  });

  it('converts only the edited bound and uses the exact untouched bound for validation', () => {
    const nextMinute = demandLocalMinute('2026-12-01T10:01:00Z');
    expect(demandDraftWindowPatch(saved, initial, { ...initial, endsAt: nextMinute })).toEqual({
      endsAt: new Date(nextMinute).toISOString(),
    });
    const earlierMinute = demandLocalMinute('2026-12-01T09:59:00Z');
    expect(demandDraftWindowPatch(saved, initial, { ...initial, endsAt: earlierMinute })).toBeNull();
  });

  it('rejects invalid local times rather than silently normalizing them', () => {
    for (const endsAt of ['not-a-date', '2099-02-31T12:00']) {
      expect(demandDraftWindowPatch(saved, initial, { ...initial, endsAt })).toBeNull();
    }
  });
});

describe('local clock transitions', () => {
  const empty = { startsAt: '', endsAt: '' };

  it('accepts empty creation bounds and rejects reversed bounds before sending', () => {
    expect(demandCreateWindow(empty)).toEqual({ startsAt: undefined, endsAt: undefined });
    expect(demandCreateWindow({ startsAt: '2027-01-03T10:00', endsAt: '2027-01-02T10:00' })).toBeNull();
  });

  it.each([
    ['America/New_York', '2027-03-14T02:30', '2027-11-07T01:30', '2027-11-07T03:30', '2027-11-07T08:30:00.000Z'],
    ['Australia/Lord_Howe', '2027-10-03T02:15', '2027-04-04T01:45', '2027-04-04T03:30', '2027-04-03T17:00:00.000Z'],
  ])('does not choose a missing or repeated minute in %s', (timezone, gap, fold, normal, iso) => {
    vi.stubEnv('TZ', timezone);
    try {
      expect(demandCreateWindow({ ...empty, startsAt: gap })).toBeNull();
      expect(demandDraftWindowPatch({}, empty, { ...empty, startsAt: gap })).toBeNull();
      expect(demandCreateWindow({ ...empty, endsAt: fold })).toBeNull();
      expect(demandDraftWindowPatch({}, empty, { ...empty, startsAt: fold })).toBeNull();
      expect(demandCreateWindow({ ...empty, startsAt: normal })).toEqual({ startsAt: iso, endsAt: undefined });
      expect(demandDraftWindowPatch({}, empty, { ...empty, startsAt: normal })).toEqual({ startsAt: iso });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
