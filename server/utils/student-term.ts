import type { AcademicTerm } from '../../src/types';

/** An explicit archived or missing term is invalid, not permission to switch terms. */
export function resolveActiveStudentTerm(
  explicitTermId: string | null | undefined,
  terms: readonly AcademicTerm[],
): AcademicTerm | undefined {
  return explicitTermId
    ? terms.find(term => term.id === explicitTermId && term.active)
    : terms.find(term => term.isCurrent && term.active);
}
