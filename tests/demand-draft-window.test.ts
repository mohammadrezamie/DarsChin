import { describe, expect, it } from 'vitest';
import { demandDraftWindowPatch, demandLocalMinute } from '../src/utils/demand-draft-window';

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
