import type { CourseOffering, StudentPlan } from '../types';

type SavedGroupReferences=Pick<StudentPlan,'selectedOfferingIds'|'offeringPriorities'>;
type OfferingIdentity=Pick<CourseOffering,'termId'|'campusId'|'courseId'|'groupCode'>;

/** Read-only guard: a stored group ID is not a transferable identity. */
export function hasSavedOfferingReference(plans:readonly SavedGroupReferences[],id:string){
 return plans.some(plan=>plan.selectedOfferingIds?.includes(id)||
  Object.values(plan.offeringPriorities||{}).some(ids=>Array.isArray(ids)&&ids.includes(id)));
}
export function offeringIdentityChanged(previous:OfferingIdentity,next:OfferingIdentity){
 return (['termId','campusId','courseId','groupCode'] as const).some(key=>previous[key]!==next[key]);
}
export function validOfferingNumericInput(value:unknown){
 return typeof value==='number'||(typeof value==='string'&&value.trim()!==''&&/^\d+$/.test(value.trim()));
}
