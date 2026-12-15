import type { CourseEligibilityResult } from '../types';
import { detectPlanConflicts, preparePlanOffering, unverifiedSameDayExam } from './plan-conflicts';
import { catalogSearchKey } from '../utils/catalog-search';
import { canPrioritizeOffering } from './student-flow-stage';

const toOffering = (row: CourseEligibilityResult) => ({
  id:row.offeringId,courseId:row.courseId,dayOfWeek:row.dayOfWeek,
  startTime:row.startTime,endTime:row.endTime,examDate:row.examDate,
});

/** Read-only preview of replacing a course's primary, including saved groups outside the wishlist. */
export function createTeacherChoiceReviewer(selectedIds: readonly string[], rows: readonly CourseEligibilityResult[]) {
  const byId = new Map<string,CourseEligibilityResult[]>();
  for (const row of rows) {
    const matches=byId.get(row.offeringId) ?? [];
    matches.push(row);
    byId.set(row.offeringId,matches);
  }
  const saved: CourseEligibilityResult[] = [];
  let missingSaved = false;
  for (const id of new Set(selectedIds)) {
    const matches=byId.get(id);
    if (!matches || matches.length!==1) {missingSaved=true;continue;}
    saved.push(matches[0]);
  }
  const savedCounts=new Map<string,number>();
  for(const row of saved)savedCounts.set(row.courseId,(savedCounts.get(row.courseId)??0)+1);
  const ambiguousSaved=[...savedCounts.values()].some(count=>count>1);
  return (candidate:CourseEligibilityResult)=>{
  const peers=saved.filter(row=>row.courseId!==candidate.courseId);
  let incomplete=missingSaved||ambiguousSaved||byId.get(candidate.offeringId)?.length!==1||byId.get(candidate.offeringId)?.[0].courseId!==candidate.courseId;
  const prepared=preparePlanOffering(toOffering(candidate));
  const warnings: {offeringId:string;courseName:string;kind:'CLASS'|'EXAM'|'EXAM_REVIEW'}[]=[];
  for(const peer of peers){
    const other=preparePlanOffering(toOffering(peer));
    if(!other.session||!other.exam)incomplete=true;
    for(const conflict of detectPlanConflicts([prepared.offering,other.offering])){
      warnings.push({offeringId:peer.offeringId,courseName:peer.courseName,kind:conflict.kind});
    }
    if(unverifiedSameDayExam(candidate.examDate,peer.examDate)){
      incomplete=true;
      warnings.push({offeringId:peer.offeringId,courseName:peer.courseName,kind:'EXAM_REVIEW'});
    }
  }
  return {warnings,incomplete:incomplete||!prepared.session||!prepared.exam};
  };
}

export function teacherChoiceReview(candidate:CourseEligibilityResult,selectedIds:readonly string[],rows:readonly CourseEligibilityResult[]){
 return createTeacherChoiceReviewer(selectedIds,rows)(candidate);
}
export type TeacherChoiceFilter='all'|'eligible'|'review';
/** Search and filtering are display-only; saved primary and alternatives remain in view. */
export function filterTeacherChoices<T extends {item:CourseEligibilityResult;review:ReturnType<typeof teacherChoiceReview>}>(choices:readonly T[],savedIds:readonly string[],query:string,filter:TeacherChoiceFilter):T[]{
 const key=catalogSearchKey(query),saved=new Set(savedIds);
 return choices.filter(({item,review})=>saved.has(item.offeringId)||((!key||[item.instructor??'',item.groupCode??'',item.dayOfWeek??''].some(value=>catalogSearchKey(value).includes(key)))&&
  (filter==='all'||(filter==='eligible'?canPrioritizeOffering(item):!canPrioritizeOffering(item)||review.incomplete||review.warnings.length>0))));
}

/** Duplicate report identities are not independent choices, even if their
 * attributes agree. Exclude every occurrence; keep saved IDs untouched. */
export function teacherReportInventory(rows:readonly CourseEligibilityResult[]){
 const counts=new Map<string,number>();
 for(const row of rows)counts.set(row.offeringId,(counts.get(row.offeringId)??0)+1);
 const duplicateIds=new Set([...counts].filter(([,n])=>n>1).map(([id])=>id));
 return {uniqueRows:rows.filter(row=>!duplicateIds.has(row.offeringId)),duplicateIds};
}
