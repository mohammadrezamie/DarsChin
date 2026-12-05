import type {AcademicRule,Curriculum,CurriculumCourse,DemandSurvey,Track} from '../types';
import {analyzeCurriculumDependencies,readDependencySources} from './course-dependency-insights';

export type DemandDependencyReport=
  {status:'unavailable';reason:'chart'|'scope'|'rules'}|
  {status:'ready';curriculumId:string;version:string;trackId:string|null;hasChoices:boolean;unavailableCourseIds:string[];
    rows:{courseId:string;directDependents:number;downstreamCount:number;longestChain:number;downstreamIds:string[]}[]};

/** Analyze exactly the historical survey chart and shared or single-track graph.
 * Structural reachability is not a prediction of graduation or blocked enrollment.
 */
export function demandDependencyReport(survey:DemandSurvey,charts:readonly Curriculum[],
  assignments:readonly CurriculumCourse[],rules:readonly AcademicRule[],tracks:readonly Pick<Track,'id'|'majorId'|'active'>[]):DemandDependencyReport{
  const candidates=charts.filter(c=>c.id===survey.curriculumId);
  if(!survey.curriculumId||candidates.length!==1)return {status:'unavailable',reason:'chart'};
  const chart=candidates[0];
  if(!['active','archived'].includes(chart.status)||!chart.version)return {status:'unavailable',reason:'chart'};
  if(chart.universityId!==survey.universityId||chart.campusId!==survey.campusId||
    chart.degreeLevelId!==survey.degreeLevelId||chart.majorId!==survey.majorId||
    survey.entryYearIds.length!==1||survey.entryYearIds[0]!==chart.entryYearId||survey.trackIds.length>1)
    return {status:'unavailable',reason:'scope'};
  const trackId=survey.trackIds[0]||null;
  if(trackId&&tracks.filter(t=>t.id===trackId&&t.majorId===chart.majorId).length!==1)
    return {status:'unavailable',reason:'scope'};
  const scoped=assignments.filter(a=>a.curriculumId===chart.id&&a.active!==false);
  const common=new Set(scoped.filter(a=>!a.trackId).map(a=>a.courseId));
  const allowed=new Set(scoped.filter(a=>!a.trackId||a.trackId===trackId).map(a=>a.courseId));
  // General demand may include explicitly selectable track electives. Never mix
  // the track graphs or report those courses as having zero dependencies.
  const activeTrackIds=new Set(tracks.filter(t=>t.majorId===chart.majorId&&t.active).map(t=>t.id));
  const electiveIds=new Set(scoped.filter(a=>a.trackId&&activeTrackIds.has(a.trackId)&&
    a.classification==='TRACK_ELECTIVE').map(a=>a.courseId));
  const unavailableCourseIds=survey.courseIds.filter(id=>!allowed.has(id));
  if(!allowed.size||new Set(survey.courseIds).size!==survey.courseIds.length||
    unavailableCourseIds.some(id=>!!trackId||!electiveIds.has(id)))return {status:'unavailable',reason:'scope'};
  const applicable=rules.filter(r=>r.curriculumId===chart.id&&(!r.trackId||r.trackId===trackId));
  for(const rule of applicable){
    if((rule.majorId&&rule.majorId!==chart.majorId)||(rule.entryYearId&&rule.entryYearId!==chart.entryYearId)||
      !['PREREQUISITE','COREQUISITE','CONTEXTUAL_RETAKE_RULE'].includes(rule.relationshipType))
      return {status:'unavailable',reason:'rules'};
    if(rule.relationshipType==='CONTEXTUAL_RETAKE_RULE')continue;
    const membership=rule.trackId?allowed:common;
    const sources=readDependencySources(rule.expression);
    if(!sources||!membership.has(rule.targetCourseId)||sources.some(source=>!membership.has(source.id)))
      return {status:'unavailable',reason:'rules'};
  }
  const graph=analyzeCurriculumDependencies(chart.id,[...allowed],applicable);
  if(!graph.valid)return {status:'unavailable',reason:'rules'};
  const offered=new Set(survey.courseIds);
  return {status:'ready',curriculumId:chart.id,version:chart.version,trackId,hasChoices:graph.hasChoices,unavailableCourseIds,
    rows:graph.insights.filter(row=>offered.has(row.courseId)).map(({courseId,directDependents,downstreamCount,longestChain,downstreamIds})=>
      ({courseId,directDependents,downstreamCount,longestChain,downstreamIds}))};
}
