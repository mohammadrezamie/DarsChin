import type { CourseEligibilityResult } from '../types';
import { detectPlanConflicts, preparePlanOffering, unverifiedSameDayExam } from './plan-conflicts';

const toOffering = (row: CourseEligibilityResult) => ({
  id:row.offeringId,courseId:row.courseId,dayOfWeek:row.dayOfWeek,
  startTime:row.startTime,endTime:row.endTime,examDate:row.examDate,
});

/** Read-only preview of replacing a course's primary, including saved groups outside the wishlist. */
export function teacherChoiceReview(candidate: CourseEligibilityResult, selectedIds: readonly string[], rows: readonly CourseEligibilityResult[]) {
  const byId = new Map<string,CourseEligibilityResult[]>();
  for (const row of rows) {
    const matches=byId.get(row.offeringId) ?? [];
    matches.push(row);
    byId.set(row.offeringId,matches);
  }
  const peers: CourseEligibilityResult[] = [];
  let incomplete = byId.get(candidate.offeringId)?.length !== 1;
  for (const id of new Set(selectedIds)) {
    const matches=byId.get(id);
    if (!matches || matches.length!==1) {incomplete=true;continue;}
    if(matches[0].courseId!==candidate.courseId) peers.push(matches[0]);
  }
  const prepared=preparePlanOffering(toOffering(candidate));
  const warnings: {offeringId:string;courseName:string;kind:'CLASS'|'EXAM'|'EXAM_REVIEW'}[]=[];
  for(const peer of peers){
    const other=preparePlanOffering(toOffering(peer));
    if(!other.session||!other.exam)incomplete=true;
    for(const conflict of detectPlanConflicts([prepared.offering,other.offering])){
      warnings.push({offeringId:peer.offeringId,courseName:peer.courseName,kind:conflict.kind});
    }
    if(unverifiedSameDayExam(candidate.examDate,peer.examDate)){
      warnings.push({offeringId:peer.offeringId,courseName:peer.courseName,kind:'EXAM_REVIEW'});
    }
  }
  return {warnings,incomplete:incomplete||!prepared.session||!prepared.exam};
}
