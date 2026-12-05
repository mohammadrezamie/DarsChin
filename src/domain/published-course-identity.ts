import type { Course, Curriculum, CurriculumCourse, AcademicRule } from '../types';
import { readDependencySources } from './course-dependency-insights';

/** Course identifiers and academic semantics shared by already-published charts. */
export function publishedCourseIds(charts:readonly Curriculum[], assignments:readonly CurriculumCourse[], rules:readonly AcademicRule[]):Set<string>{
  const published=new Set(charts.filter(chart=>chart.status==='active'||chart.status==='archived').map(chart=>chart.id));
  const result=new Set(assignments.filter(row=>published.has(row.curriculumId)).map(row=>row.courseId));
  for(const rule of rules){
    if(!published.has(rule.curriculumId))continue;
    result.add(rule.targetCourseId);
    for(const source of readDependencySources(rule.expression)||[])result.add(source.id);
  }
  return result;
}
export function courseAcademicIdentity(course:Course){
  return {
    code:course.code,units:course.units,practicalUnits:course.practicalUnits??0,
    category:course.category,active:course.active,isExtraUnit:course.isExtraUnit??false,
    alternateCodes:course.alternateCodes??[],courseCodes:course.courseCodes??[],
  };
}
