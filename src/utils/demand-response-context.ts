import type { DemandResponse, DemandFormQuestion, DemandFormAnswers } from '../types';
import { validateDemandAnswers } from '../domain/demand-form';

/**
 * Check identity and response shape at the UI boundary. Successful HTTP is not
 * sufficient proof that a response belongs to the currently selected survey
 * and signed-in student. A null response is valid for an unanswered survey.
 *
 * This check does not replace server authorization or academic eligibility.
 */
export function isDemandResponseForContext(
  response: unknown,
  userId: string | null | undefined,
  surveyId: string,
  allowedCourseIds: readonly string[],
  questions?: readonly DemandFormQuestion[],
): response is DemandResponse | null {
  if (!userId || !surveyId) return false;
  if (response === null) return true;
  if (!response || typeof response !== 'object' || Array.isArray(response)) return false;

  const candidate = response as Partial<DemandResponse>;
  if (candidate.userId !== userId || candidate.surveyId !== surveyId) return false;
  if (typeof candidate.studentNumber !== 'string') return false;
  if (!['YES', 'NO', 'UNKNOWN'].includes(candidate.anticipatedGraduation as string)) return false;
  if (!Array.isArray(candidate.courseIds) || !candidate.courseIds.every(id => typeof id === 'string')) return false;

  const unique = new Set(candidate.courseIds);
  const allowed = new Set(allowedCourseIds);
  return unique.size === candidate.courseIds.length &&
    candidate.courseIds.every(id => allowed.has(id)) &&
    (!questions || validateDemandAnswers(questions,candidate.answers).ok);
}


type DemandResponseDraft = Pick<DemandResponse, 'studentNumber' | 'anticipatedGraduation' | 'courseIds'> & {
  answers: DemandFormAnswers;
};

function orderedAnswers(answers: DemandFormAnswers) {
  return Object.entries(answers).flatMap<[string,string|string[]]>(([key, value]) => {
    if (typeof value === 'string') return value.trim() ? [[key, value.trim()]] : [];
    return value.length ? [[key, [...value].sort()]] : [];
  }).sort((a,b) => String(a[0]).localeCompare(String(b[0])));
}

function canonicalStudentNumber(value: string) {
  return value.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
}

/** A response belonging to this form may still describe a previous save. */
export function demandResponseReceiptMatches(
  submitted: DemandResponseDraft, saved: DemandResponse,
): boolean {
  return canonicalStudentNumber(submitted.studentNumber) === saved.studentNumber &&
    /^\d{6,20}$/.test(saved.studentNumber) &&
    submitted.anticipatedGraduation === saved.anticipatedGraduation &&
    JSON.stringify([...submitted.courseIds].sort()) === JSON.stringify([...saved.courseIds].sort()) &&
    JSON.stringify(orderedAnswers(submitted.answers)) === JSON.stringify(orderedAnswers(saved.answers || {}));
}

/** Treat course and multiple-choice order as immaterial, but protect changed values. */
export function hasUnsavedDemandResponse(
  draft: DemandResponseDraft, saved: DemandResponse | null, profileStudentNumber?: string,
): boolean {
  return draft.studentNumber.trim() !== (saved?.studentNumber || profileStudentNumber || '').trim() ||
    draft.anticipatedGraduation !== (saved?.anticipatedGraduation || 'UNKNOWN') ||
    JSON.stringify([...draft.courseIds].sort()) !== JSON.stringify([...(saved?.courseIds || [])].sort()) ||
    JSON.stringify(orderedAnswers(draft.answers)) !== JSON.stringify(orderedAnswers(saved?.answers || {}));
}
