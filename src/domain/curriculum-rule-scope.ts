import type { AcademicRule, CurriculumCourse } from '../types';
import { analyzeCurriculumDependencies } from './course-dependency-insights';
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

/** Validate common rules and each independent track with its inherited common edges. */
export function scopedDependencyErrors(assignments:readonly CurriculumCourse[], rules:readonly AcademicRule[], curriculumId:string, changedTrack?:string|null):string[]{
  const chartRules=rules.filter(rule=>rule.curriculumId===curriculumId);
  const scopes=changedTrack ? [changedTrack] : [...new Set<string|null>([
    null,...assignments.filter(row=>row.curriculumId===curriculumId&&row.active!==false).map(row=>row.trackId||null),
    ...chartRules.map(rule=>rule.trackId||null),
  ])];
  const errors=new Set<string>();
  for(const scope of scopes){
    const ids=[...ruleScopeCourseIds(assignments,curriculumId,scope)];
    const applicable=chartRules.filter(rule=>!rule.trackId||rule.trackId===scope);
    for(const error of analyzeCurriculumDependencies(curriculumId,ids,applicable).errors)errors.add(error);
  }
  return [...errors];
}
