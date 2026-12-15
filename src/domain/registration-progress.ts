import type { RegistrationStep } from './registration-queue';

/**
 * Marks are a manual, session-local checklist; they never confirm enrollment
 * with the university. An offering/code change must invalidate a previous mark.
 *
 * v2 deliberately does not accept old course-ID-only marks. Those could make a
 * newly selected group look registered even though it was never checked.
 */
export function registrationProgressToken(
  step: Pick<RegistrationStep, 'courseId' | 'offeringId' | 'groupCode' | 'copyCode'>,
): string {
  return JSON.stringify(['v2', step.courseId, step.offeringId, step.groupCode, step.copyCode]);
}

/** Manual marks need a complete group identity, not an eligibility grant. */
export function registrationMarkIdentityKnown(step:Pick<RegistrationStep,'courseId'|'offeringId'|'groupCode'|'copyCode'|'ambiguousPrimary'>){
 return !step.ambiguousPrimary&&[step.courseId,step.offeringId,step.groupCode,step.copyCode].every(value=>typeof value==='string'&&value.trim().length>0);
}

/** Only exact current offerings count as done; stale and legacy entries never do. */
export function completedRegistrationCourseIds(
  steps: readonly RegistrationStep[],
  storedTokens: readonly string[],
): Set<string> {
  const tokens = new Set(storedTokens);
  return new Set(steps
    .filter(step => registrationMarkIdentityKnown(step) && tokens.has(registrationProgressToken(step)))
    .map(step => step.courseId));
}

/** A removed/replaced group must not become checked again if later reselected. */
export function pruneRegistrationTokens(
  steps: readonly RegistrationStep[],
  storedTokens: readonly string[],
): string[] {
  const current = new Set(steps.filter(registrationMarkIdentityKnown).map(registrationProgressToken));
  return storedTokens.filter(token => current.has(token));
}

/** Preserve exact saved marks when their offering has no current evaluation. */
export function reconcileRegistrationTokens(
  steps: readonly RegistrationStep[],
  storedTokens: readonly string[],
  unverifiedOfferingIds: ReadonlySet<string>,
  chosenCourseIds?: ReadonlySet<string>,
): string[] {
  const current = pruneRegistrationTokens(steps, storedTokens);
  if (!unverifiedOfferingIds.size) return current;
  const retained = new Set(current);
  const ambiguousCourses=new Set(steps.filter(step=>step.ambiguousPrimary).map(step=>step.courseId));
  return storedTokens.filter(token => {
    if (retained.has(token)) return true;
    try {
      const row: unknown = JSON.parse(token);
      return Array.isArray(row) && row.length === 5 && row[0] === 'v2' &&
        typeof row[1] === 'string' && typeof row[2] === 'string' &&
        !ambiguousCourses.has(row[1]) && unverifiedOfferingIds.has(row[2]) && (!chosenCourseIds || chosenCourseIds.has(row[1]));
    } catch { return false; }
  });
}

/** Discard legacy, malformed and oversized values from tab storage. */
export function parseStoredRegistrationTokens(raw: string | null): string[] {
  if (!raw || raw.length > 64_000) return [];
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    return [...new Set(values.filter((value): value is string => {
      if (typeof value !== 'string' || value.length > 800 || value.length < 12) return false;
      try {
        const parts: unknown = JSON.parse(value);
        return Array.isArray(parts) && parts.length === 5 && parts[0] === 'v2' &&
          parts.slice(1, 4).every(item => typeof item === 'string' && item.length > 0) &&
          (parts[4] === null || typeof parts[4] === 'string');
      } catch { return false; }
    }))].slice(0, 300);
  } catch {
    return [];
  }
}
