import type { CourseEligibilityResult } from '../types';

const exactId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.trim() === id;

/** Validate report identities before any UI looks up groups by offering ID. */
export function readStudentEvaluationRows(value: unknown): CourseEligibilityResult[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        !exactId(row.offeringId) || !exactId(row.courseId) || seen.has(row.offeringId)) return null;
    seen.add(row.offeringId);
  }
  return value;
}
