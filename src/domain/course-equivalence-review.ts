import type { Course, Curriculum, CurriculumCourse, StudentAcademicProfile, StudentPassedCourse } from '../types';

export interface EquivalenceProposal { sourceAttemptId:string; targetCourseId:string }
export type EquivalenceIssue='SOURCE_ATTEMPT_UNAVAILABLE'|'SOURCE_NOT_COMMON'|'TARGET_NOT_COMMON'|
  'PASS_EVIDENCE_INCOMPLETE'|'DUPLICATE_SOURCE'|'DUPLICATE_TARGET'|'COURSE_DEFINITION_INVALID'|'ACADEMIC_FIELDS_DIFFER';

/**
 * Read-only screening of explicit one-to-one proposals. A reviewable proposal
 * is not a recognition decision, earned credit or permission to transfer.
 * Track-specific and many-to-many mappings need separate policy and review.
 */
export function reviewCourseEquivalence(input:{
  profile:StudentAcademicProfile;source:Curriculum;target:Curriculum;
  assignments:readonly CurriculumCourse[];courses:readonly Course[];
  attempts:readonly StudentPassedCourse[];proposals:readonly EquivalenceProposal[];
}){
  const {profile,source,target,assignments,courses,attempts,proposals}=input;
  const common=(chart:Curriculum)=>new Set(assignments.filter(row=>row.curriculumId===chart.id&&
    row.active!==false&&!row.trackId).map(row=>row.courseId));
  const sourceIds=common(source),targetIds=common(target);
  const own=attempts.filter(attempt=>attempt.userId===profile.userId);
  const ownById=new Map<string,StudentPassedCourse[]>();
  for(const attempt of own)ownById.set(attempt.id,[...(ownById.get(attempt.id)||[]),attempt]);
  const courseById=new Map(courses.map(course=>[course.id,course]));
  const sourceCounts=new Map<string,number>(),targetCounts=new Map<string,number>();
  for(const proposal of proposals){
    const matches=ownById.get(proposal.sourceAttemptId);
    if(matches?.length===1)sourceCounts.set(matches[0].courseId,(sourceCounts.get(matches[0].courseId)||0)+1);
    targetCounts.set(proposal.targetCourseId,(targetCounts.get(proposal.targetCourseId)||0)+1);
  }
  const validCourse=(course:Course|undefined):course is Course=>!!course&&course.active===true&&
    Number.isFinite(course.units)&&course.units>=0&&Number.isFinite(course.practicalUnits??0)&&
    (course.practicalUnits??0)>=0&&(course.practicalUnits??0)<=course.units;
  const rows=proposals.map(proposal=>{
    const issues:EquivalenceIssue[]=[];
    const matches=ownById.get(proposal.sourceAttemptId);
    const attempt=matches?.length===1?matches[0]:undefined;
    const sourceCourse=attempt?courseById.get(attempt.courseId):undefined;
    const targetCourse=targetIds.has(proposal.targetCourseId)?courseById.get(proposal.targetCourseId):undefined;
    if(!attempt)issues.push('SOURCE_ATTEMPT_UNAVAILABLE');
    else{
      if(!sourceIds.has(attempt.courseId))issues.push('SOURCE_NOT_COMMON');
      if((sourceCounts.get(attempt.courseId)||0)>1)issues.push('DUPLICATE_SOURCE');
      // Deliberately stricter than legacy progress reporting: missing grades
      // and inconsistent attempts require evidence, never automatic credit.
      if((attempt.status!==undefined&&attempt.status!=='PASSED')||
        typeof attempt.grade!=='number'||!Number.isFinite(attempt.grade)||attempt.grade<10||attempt.grade>20){
        issues.push('PASS_EVIDENCE_INCOMPLETE');
      }
    }
    if(!targetIds.has(proposal.targetCourseId))issues.push('TARGET_NOT_COMMON');
    if((targetCounts.get(proposal.targetCourseId)||0)>1)issues.push('DUPLICATE_TARGET');
    if(!validCourse(sourceCourse)||!validCourse(targetCourse))issues.push('COURSE_DEFINITION_INVALID');
    else if(sourceCourse.units!==targetCourse.units||(sourceCourse.practicalUnits??0)!==(targetCourse.practicalUnits??0)||
      sourceCourse.category!==targetCourse.category||!!sourceCourse.isExtraUnit!==!!targetCourse.isExtraUnit){
      issues.push('ACADEMIC_FIELDS_DIFFER');
    }
    return {sourceAttemptId:proposal.sourceAttemptId,targetCourseId:proposal.targetCourseId,
      sourceCourseId:attempt?.courseId??null,sourceUnits:validCourse(sourceCourse)?sourceCourse.units:null,
      targetUnits:validCourse(targetCourse)?targetCourse.units:null,
      status:issues.length?'NEEDS_REVIEW' as const:'REVIEWABLE' as const,issues};
  });
  const selected=new Set(proposals.map(row=>row.sourceAttemptId));
  return {sourceCurriculumId:source.id,targetCurriculumId:target.id,
    rows,unmappedAttemptIds:own.filter(attempt=>!selected.has(attempt.id)).map(attempt=>attempt.id),
    reviewableCount:rows.filter(row=>row.status==='REVIEWABLE').length,
    requiresHumanApproval:true as const,creditsGranted:0 as const};
}
