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

export interface StudentEvaluationScope {
  studentId: string;
  termId: string;
  curriculumId: string;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

/** Use the saved plan's resolved term when an older profile has no explicit term. */
export function readStudentPlanTerm(value: unknown, studentId: string, explicitTermId: unknown): string | null {
  const plan = record(value);
  if (!plan || !exactId(studentId) || plan.userId !== studentId || !exactId(plan.termId)) return null;
  if (explicitTermId != null && explicitTermId !== '' && explicitTermId !== plan.termId) return null;
  return plan.termId;
}

/** A structurally valid report is not enough: it must describe this exact academic context. */
export function matchesStudentEvaluationScope(value: unknown, expected: StudentEvaluationScope | null): boolean {
  if (!expected || !exactId(expected.studentId) || !exactId(expected.termId) || !exactId(expected.curriculumId)) return false;
  const data = record(value);
  const report = record(data?.report);
  const context = record(data?.context);
  return report?.studentId === expected.studentId && report.termId === expected.termId && report.curriculumId === expected.curriculumId &&
    record(context?.profile)?.userId === expected.studentId && record(context?.term)?.id === expected.termId &&
    record(context?.curriculum)?.id === expected.curriculumId;
}
