import type { AcademicRule, CurriculumCourse } from '../types';
import { extractSourceCourseIds } from '../utils/academic';

/** Shared assignments are available to every track, but track assignments never substitute for shared ones. */
export function ruleScopeCourseIds(assignments: readonly CurriculumCourse[], curriculumId: string, trackId?: string|null): Set<string> {
  return new Set(assignments.filter(row=>row.curriculumId===curriculumId&&row.active!==false&&
    (!row.trackId||row.trackId===trackId)).map(row=>row.courseId));
}

/** An explicit rule edit must precede removal of an assignment that would invalidate a relationship. */
export function rulesBlockingAssignmentRemoval(remaining:readonly CurriculumCourse[], rules:readonly AcademicRule[], curriculumId:string, courseId:string):string[]{
  return rules.filter(rule=>{
    if(rule.curriculumId!==curriculumId)return false;
    const sources=extractSourceCourseIds(rule.expression);
    if(rule.targetCourseId!==courseId&&!sources.includes(courseId))return false;
    const allowed=ruleScopeCourseIds(remaining,curriculumId,rule.trackId);
    return !allowed.has(rule.targetCourseId)||!sources.length||sources.some(id=>!allowed.has(id));
  }).map(rule=>rule.id);
}
