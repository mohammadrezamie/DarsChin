import type { RegistrationStep } from './registration-queue';

/** Presentation only: a local checklist never proves official registration. */
export function registrationReadiness(
  steps: readonly RegistrationStep[],
  chosenIds: readonly string[] | undefined,
  marked: ReadonlySet<string>,
  verified: boolean,
) {
  const queued = new Set(steps.map(step=>step.courseId));
  const chosen = [...new Set(chosenIds ?? [...queued])];
  const missing = chosen.filter(id=>!queued.has(id));
  const manualMarks = steps.filter(step=>marked.has(step.courseId)).length;
  const actionable = verified ? steps.filter(step=>step.ready && Boolean(step.copyCode) &&
    !marked.has(step.courseId) && step.dependencyCourseIds.every(id=>marked.has(id))) : [];
  const needsReview = verified ? steps.filter(step=>!step.ready || !step.copyCode).length : null;
  const waitingForDependency = verified ? steps.filter(step=>step.ready && Boolean(step.copyCode) &&
    !marked.has(step.courseId) && step.dependencyCourseIds.some(id=>!marked.has(id))).length : null;
  return {chosen:chosen.length,queued:queued.size,missing,manualMarks,actionable:verified?actionable.length:null,
    needsReview,waitingForDependency,next:actionable[0]??null};
}
