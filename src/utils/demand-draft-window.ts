import { validDemandWindow } from '../domain/course-demand';
import type { DemandSurvey } from '../types';

type SavedWindow = Pick<DemandSurvey, 'startsAt' | 'endsAt'>;
type WindowFields = { [K in keyof Required<SavedWindow>]: string };
type WindowPatch = { [K in keyof SavedWindow]: string | null };

const bounds = ['startsAt', 'endsAt'] as const;

export function demandLocalMinute(value: string | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function uniqueLocalMinute(value: string): string | null {
  const instant = new Date(value);
  const millis = instant.getTime();
  if (!Number.isFinite(millis) || demandLocalMinute(instant.toISOString()) !== value) return null;
  const offset = instant.getTimezoneOffset();
  const day = 24 * 60 * 60_000;
  // A repeated clock minute has a second valid instant on the other offset.
  for (const neighbor of [millis - day, millis + day]) {
    const alternative = new Date(neighbor).getTimezoneOffset();
    if (alternative !== offset &&
        demandLocalMinute(new Date(millis + (alternative - offset) * 60_000).toISOString()) === value) return null;
  }
  return instant.toISOString();
}

export function demandCreateWindow(edited: WindowFields): SavedWindow | null {
  const patch = demandDraftWindowPatch({}, { startsAt: '', endsAt: '' }, edited);
  return patch === null ? null : { startsAt: patch.startsAt ?? undefined, endsAt: patch.endsAt ?? undefined };
}

/**
 * The local input displays only minute precision. Do not send unchanged
 * fields back: even a refresh during editing must not turn them into writes.
 */
export function demandDraftWindowPatch(
  saved: SavedWindow, initial: WindowFields, edited: WindowFields,
): WindowPatch | null {
  const patch: WindowPatch = {};
  for (const bound of bounds) {
    const value = edited[bound];
    if (value === initial[bound]) continue;
    if (!value) {
      patch[bound] = null;
      continue;
    }
    const instant = uniqueLocalMinute(value);
    if (!instant) return null;
    patch[bound] = instant;
  }
  const effective = (bound: typeof bounds[number]) =>
    Object.hasOwn(patch, bound) ? patch[bound] ?? undefined : saved[bound];
  return validDemandWindow(effective('startsAt'), effective('endsAt')) ? patch : null;
}
