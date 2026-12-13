import type { CourseEligibilityResult } from '../types';

export type RegistrationStage = 'courses' | 'preferences';

/** بازگشت به مرحلهٔ محفوظ: تا وقتی درسی انتخاب نشده، مرحلهٔ استاد باز نمی‌شود. */
export function initialRegistrationStage(step: number, selectedCount: number): RegistrationStage {
  return step >= 5 && selectedCount > 0 ? 'preferences' : 'courses';
}

/** اولویتِ نمایش استادها از همان ترتیب مشترک صف ثبت گرفته می‌شود. */
export function orderedChosenCourses(chosen: readonly string[], priority: readonly string[]): string[] {
  const active = new Set(chosen);
  return [...new Set([...priority.filter(id => active.has(id)), ...chosen])];
}

/** انتخاب‌های یک برنامهٔ قدیمی نباید بدون درخواست دوبارهٔ دانشجو وارد صف جدید شوند. */
export function activeRegistrationOfferingIds(
  selectedOfferingIds: readonly string[],
  evaluations: readonly import('../types').CourseEligibilityResult[],
  chosenCourseIds?: readonly string[],
): string[] {
  if (!chosenCourseIds) return [...selectedOfferingIds];
  const included = new Set(chosenCourseIds);
  const courseByOffering = new Map(evaluations.map(row => [row.offeringId, row.courseId]));
  return selectedOfferingIds.filter(id => included.has(courseByOffering.get(id) || ''));
}

/** هماهنگ با تصمیم نهایی موتور صلاحیت؛ canSelect به‌تنهایی کافی نیست. */
export function canPrioritizeOffering(
  row: Pick<import('../types').CourseEligibilityResult,'canSelect'|'isEligible'|'overallStatus'>,
): boolean {
  return row.canSelect === true && row.isEligible === true && row.overallStatus === 'AVAILABLE';
}

/** Preserve distinct saved groups without guessing which one is primary. */
export function selectedGroupsByCourse(
  selectedOfferingIds: readonly string[],
  evaluations: readonly CourseEligibilityResult[],
): Map<string, CourseEligibilityResult[]> {
  const byId = new Map<string, CourseEligibilityResult>();
  for (const row of evaluations) if (!byId.has(row.offeringId)) byId.set(row.offeringId, row);
  const grouped = new Map<string, CourseEligibilityResult[]>();
  for (const id of new Set(selectedOfferingIds)) {
    const row = byId.get(id);
    if (!row) continue;
    const groups = grouped.get(row.courseId) ?? [];
    groups.push(row);
    grouped.set(row.courseId, groups);
  }
  return grouped;
}

/** Only one unambiguous, eligible saved group counts as a confirmed primary. */
export function currentPrimaryCoverage(
  chosenCourseIds: readonly string[],
  selectedOfferingIds: readonly string[],
  evaluations: readonly CourseEligibilityResult[],
): { total: number; ready: number; pending: number } {
  const chosen = new Set(chosenCourseIds);
  const grouped = selectedGroupsByCourse(selectedOfferingIds, evaluations);
  let ready = 0;
  for (const id of chosen) {
    const groups = grouped.get(id);
    const primary = groups?.length === 1 ? groups[0] : undefined;
    if (primary && canPrioritizeOffering(primary)) ready++;
  }
  return { total: chosen.size, ready, pending: chosen.size - ready };
}

/** An explicit primary choice repairs only the requested course and keeps all displaced groups as fallbacks. */
export function selectPrimaryGroup(
  courseId: string,
  offeringId: string,
  selected: readonly string[],
  evaluations: readonly CourseEligibilityResult[],
  priorities: readonly string[],
): { selectedOfferingIds: string[]; offeringPriority: string[] } | null {
  if (!evaluations.some(row =>
    row.courseId === courseId && row.offeringId === offeringId && canPrioritizeOffering(row)
  )) return null;
  const previous = selectedGroupsByCourse(selected, evaluations).get(courseId)?.map(row => row.offeringId) ?? [];
  const previousIds = new Set(previous);
  return {
    selectedOfferingIds: [...selected.filter(id => !previousIds.has(id) && id !== offeringId), offeringId],
    offeringPriority: promotePrimaryWithFallbacks(
      offeringId, previous[0], [...previous.slice(1), ...priorities],
    ),
  };
}

/** Reorder only queue-visible courses; keep courses without a group in their original slots. */
export function preserveCoursePrioritiesAfterQueueReorder(chosen:readonly string[],previous:readonly string[],queue:readonly string[]):string[]{
  const base=[...new Set([...previous,...chosen])];
  const allowed=new Set(base);
  const reordered=[...new Set(queue.filter(id=>allowed.has(id)))];
  const visible=new Set(reordered);
  let index=0;
  return base.map(id=>visible.has(id)?reordered[index++]:id);
}

/** ارتقای استاد جدید به اول، با نگهداری استاد قبلی و جایگزین‌ها بدون تکرار. */
export function promotePrimaryWithFallbacks(primary:string,oldPrimary:string|undefined,previous:readonly string[]):string[]{
  return [...new Set([primary,...(oldPrimary&&oldPrimary!==primary?[oldPrimary]:[]),
    ...previous.filter(id=>id!==primary&&id!==oldPrimary)])];
}
