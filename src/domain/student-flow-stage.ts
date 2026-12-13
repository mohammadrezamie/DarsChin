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

/** Group distinct saved offering IDs by course; duplicate IDs are not extra groups. */
export function selectedGroupsByCourse(
  selectedOfferingIds: readonly string[], evaluations: readonly CourseEligibilityResult[],
): Map<string,CourseEligibilityResult[]> {
  const byId=new Map<string,CourseEligibilityResult>();
  for(const row of evaluations)if(!byId.has(row.offeringId))byId.set(row.offeringId,row);
  const grouped=new Map<string,CourseEligibilityResult[]>();
  for(const id of new Set(selectedOfferingIds)){
    const row=byId.get(id);
    if(!row)continue;
    const groups=grouped.get(row.courseId)??[];
    groups.push(row);
    grouped.set(row.courseId,groups);
  }
  return grouped;
}

/** Only one distinct eligible saved group counts as a confirmed primary. */
export function currentPrimaryCoverage(
  chosenCourseIds: readonly string[],
  selectedOfferingIds: readonly string[],
  evaluations: readonly CourseEligibilityResult[],
): { total: number; ready: number; pending: number } {
  const chosen=new Set(chosenCourseIds);
  const grouped=selectedGroupsByCourse(selectedOfferingIds,evaluations);
  let ready=0;
  for(const id of chosen){
    const groups=grouped.get(id);
    if(groups?.length===1&&canPrioritizeOffering(groups[0]))ready++;
  }
  return {total:chosen.size,ready,pending:chosen.size-ready};
}

/** An explicit primary choice repairs only the requested course and keeps all displaced groups as fallbacks. */
export function selectPrimaryGroup(
  courseId:string, offeringId:string, selected:readonly string[],
  evaluations:readonly CourseEligibilityResult[], priorities:readonly string[],
):{selectedOfferingIds:string[];offeringPriority:string[]}|null{
  const matches=evaluations.filter(row=>row.offeringId===offeringId);
  if(matches.length!==1||matches[0].courseId!==courseId||!canPrioritizeOffering(matches[0]))return null;
  const previous=selectedGroupsByCourse(selected,evaluations).get(courseId)?.map(row=>row.offeringId)??[];
  const previousIds=new Set(previous);
  return {
    selectedOfferingIds:[...selected.filter(id=>!previousIds.has(id)&&id!==offeringId),offeringId],
    offeringPriority:promotePrimaryWithFallbacks(offeringId,previous[0],[...previous.slice(1),...priorities]),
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

/** Reorder the visible saved alternatives only. Missing report rows retain their
 * relative slots, and a request cannot smuggle in new or foreign alternatives.
 * The server remains the authority for whether all saved references are valid. */
export function reorderVisibleFallbacks(
  courseId:string, selected:readonly string[], evaluations:readonly CourseEligibilityResult[],
  previous:readonly string[], requested:readonly string[],
):string[]|null{
  const groups=selectedGroupsByCourse(selected,evaluations).get(courseId)??[];
  if(groups.length>1)return null;
  const primary=groups[0]?.offeringId;
  const rows=evaluations.filter(row=>row.courseId===courseId);
  const known=new Set(rows.map(row=>row.offeringId));
  if(known.size!==rows.length)return null;
  const base=[...new Set(previous)].filter(id=>id!==primary);
  const visible=base.filter(id=>known.has(id));
  const order=requested.filter(id=>id!==primary);
  // Reordering is a permutation, not adding/removing groups.
  if(order.length!==visible.length||new Set(order).size!==visible.length||order.some(id=>!visible.includes(id)))return null;
  let index=0;
  return [...(primary?[primary]:[]),...base.map(id=>known.has(id)?order[index++]:id)];
}
