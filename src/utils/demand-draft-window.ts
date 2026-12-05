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
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime()) || demandLocalMinute(instant.toISOString()) !== value) return null;
    patch[bound] = instant.toISOString();
  }
  const effective = (bound: typeof bounds[number]) =>
    Object.hasOwn(patch, bound) ? patch[bound] ?? undefined : saved[bound];
  return validDemandWindow(effective('startsAt'), effective('endsAt')) ? patch : null;
}
