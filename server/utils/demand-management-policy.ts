import {randomUUID} from 'node:crypto';
import type {DemandSurvey} from '../../src/types';
import type {DatabaseSchema} from '../db/database';
import {resolveDemandCohortCharts,demandChoicesMatchCohortCharts} from '../../src/domain/demand-cohort-charts';
import {activeDemandTrackIds} from '../../src/domain/demand-catalog';
import {preflightMultiCohortPlan,MAX_MULTI_COHORTS,type MultiCohortPlan,type MultiCohortDraft} from '../../src/domain/demand-multi-cohort';

export type DemandCatalogSource=Pick<DatabaseSchema,'universities'|'campuses'|'degreeLevels'|'majors'|'academicTerms'|'curricula'|'entryYears'|'curriculumCourses'|'courses'|'tracks'>;

// Same validation and group shape as the authenticated JSON routes.
export type SurveyCatalogScope = Pick<DemandSurvey, 'universityId' | 'campusId' | 'degreeLevelId' |
  'majorId' | 'targetTermId' | 'curriculumId' | 'entryYearIds' | 'trackIds' | 'courseIds' |
  'recommendedMinimumByCourse'>;

export function resolveStoredDemandChart(x: SurveyCatalogScope, requireActiveChart: boolean, source: DemandCatalogSource) {
  return resolveDemandCohortCharts(x, x.curriculumId && x.entryYearIds.length === 1
    ? [{entryYearId:x.entryYearIds[0], curriculumId:x.curriculumId}]
    : [], source.curricula, source.entryYears, requireActiveChart);
}

// Keep the live single-cohort schema, while sharing the per-cohort course policy.
export function surveyChoicesMatchChart(x: SurveyCatalogScope, chart: ReturnType<typeof resolveStoredDemandChart>, source: DemandCatalogSource) {
  return chart.ok === true && demandChoicesMatchCohortCharts(chart.chartsByCohort,
    [{entryYearId:x.entryYearIds[0], courseIds:x.courseIds, recommendedMinimumByCourse:x.recommendedMinimumByCourse}],
    source.curriculumCourses, source.courses, x.trackIds, activeDemandTrackIds(source.tracks,x.majorId));
}

export function hasUniqueDemandTerm(id: string, source: DemandCatalogSource): boolean {
  // A repeated identity cannot reliably identify the requested academic term.
  return source.academicTerms.filter(term => term.id === id).length === 1;
}

// Draft preparation can use an unpublished chart; student-facing publication cannot.
export function surveyCatalogError(x: SurveyCatalogScope, requireActiveChart: boolean, source: DemandCatalogSource): string | undefined {
  const validScope = source.universities.some(u => u.id === x.universityId && u.active) &&
    source.campuses.some(c => c.id === x.campusId && c.universityId === x.universityId && c.active) &&
    source.degreeLevels.some(d => d.id === x.degreeLevelId && d.active) &&
    source.majors.some(m => m.id === x.majorId && m.degreeLevelId === x.degreeLevelId && m.active) &&
    hasUniqueDemandTerm(x.targetTermId,source);
  if (!validScope || !x.curriculumId) return requireActiveChart
    ? 'انتشار فقط با چارت فعال و نیمسال معتبر همین حوزه ممکن است.'
    : 'حوزه آموزشی، نیمسال یا چارت هدف معتبر نیست.';
  // The live schema still supports one binding. Do not turn on multi-cohort writes here.
  const activeTrackIds=activeDemandTrackIds(source.tracks,x.majorId);
  if (x.entryYearIds.length !== 1 ||
      x.trackIds.some(id => !activeTrackIds.has(id))) {
    return 'ورودی یا گرایش خارج از حوزهٔ چارت است.';
  }
  const resolved = resolveStoredDemandChart(x,requireActiveChart,source);
  if (resolved.ok === false) {
    if (resolved.reason === 'cohort-unavailable') return 'ورودی یا گرایش خارج از حوزهٔ چارت است.';
    return requireActiveChart
      ? 'انتشار فقط با چارت فعال و نیمسال معتبر همین حوزه ممکن است.'
      : 'حوزه آموزشی، نیمسال یا چارت هدف معتبر نیست.';
  }
  if (!surveyChoicesMatchChart(x,resolved,source)) {
    return 'درس‌های نیازسنجی باید یکتا و متعلق به چارت فعال باشند.';
  }
  return undefined;
}

export function validateMultiCohortPlan(plan:MultiCohortPlan,source:DemandCatalogSource){
 const activeScope=source.universities.some(u=>u.id===plan.universityId&&u.active)&&
 source.campuses.some(c=>c.id===plan.campusId&&c.universityId===plan.universityId&&c.active)&&
 source.degreeLevels.some(d=>d.id===plan.degreeLevelId&&d.active)&&
 source.majors.some(m=>m.id===plan.majorId&&m.degreeLevelId===plan.degreeLevelId&&m.active);
 if(!activeScope)return {ok:false,reason:'invalid-scope'} as const;
 return preflightMultiCohortPlan(plan,source.curricula,source.entryYears,source.curriculumCourses,source.courses,activeDemandTrackIds(source.tracks,plan.majorId),source.academicTerms);
}
export function multiCohortGroupSummary(id:string,surveys:readonly DemandSurvey[]){
 const rows=surveys.filter(s=>s.multiCohortGroupId===id);
 if(!rows.length)return null;
 const first=rows[0],size=first.multiCohortGroupSize;
 if(!Number.isInteger(size)||size!<2||size!>MAX_MULTI_COHORTS||rows.length!==size||
   new Set(rows.map(s=>s.id)).size!==size||new Set(rows.map(s=>s.entryYearIds[0])).size!==size||
   new Set(rows.map(s=>s.curriculumId)).size!==size||rows.some(s=>s.entryYearIds.length!==1||!s.curriculumId||s.multiCohortGroupTitle!==first.multiCohortGroupTitle||
   s.multiCohortGroupSize!==size||s.targetTermId!==first.targetTermId||s.universityId!==first.universityId||
   s.campusId!==first.campusId||s.degreeLevelId!==first.degreeLevelId||s.majorId!==first.majorId)||
   new Set(rows.map(s=>s.multiCohortGroupIndex)).size!==size||
   rows.some(s=>!Number.isInteger(s.multiCohortGroupIndex)||s.multiCohortGroupIndex!<0||s.multiCohortGroupIndex!>=size))return null;
 const ordered=[...rows].sort((a,b)=>a.multiCohortGroupIndex!-b.multiCohortGroupIndex!);
 const statuses=new Set(ordered.map(s=>s.status));
 return {id,title:first.multiCohortGroupTitle||first.title,status:statuses.size===1?first.status:'MIXED',
   surveys:ordered.map(s=>({id:s.id,title:s.title,status:s.status,entryYearId:s.entryYearIds[0],courseCount:s.courseIds.length}))};
}
export function buildDemandGroup(draft:MultiCohortDraft,actorId:string,source:DemandCatalogSource,stamp:string){
 const plan={...draft,cohorts:draft.cohorts.map(c=>({...c,trackIds:c.trackIds??[]}))};
 const groupId='demand-group-'+randomUUID();
 const children:DemandSurvey[]=plan.cohorts.map((choice,index)=>{
  const year=source.entryYears.find(y=>y.id===choice.entryYearId)!;
  const title=(draft.title.slice(0,130)+' — ورودی '+String(year.year)).slice(0,160);
  return {id:'demand-'+randomUUID(),title,description:'',targetTermId:draft.targetTermId,
   universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,majorId:draft.majorId,
   curriculumId:choice.curriculumId,entryYearIds:[choice.entryYearId],trackIds:[...(choice.trackIds??[])],
   courseIds:[...choice.courseIds],recommendedMinimumByCourse:{...choice.recommendedMinimumByCourse},questions:[],
   status:'DRAFT',createdBy:actorId,createdAt:stamp,updatedAt:stamp,
   multiCohortGroupId:groupId,multiCohortGroupTitle:draft.title,multiCohortGroupSize:plan.cohorts.length,multiCohortGroupIndex:index};
 });
 const updatedDraft:MultiCohortDraft={...draft,cohorts:plan.cohorts,createdSurveyGroupId:groupId,revision:(draft.revision??1)+1,updatedAt:stamp};
 return {groupId,children,updatedDraft};
}
export function groupTransitionAllowed(current:string,next:DemandSurvey['status']){
 const transitions:Record<string,string[]>={DRAFT:['OPEN','ARCHIVED'],OPEN:['CLOSED'],CLOSED:['OPEN','ARCHIVED'],ARCHIVED:[]};
 return transitions[current]?.includes(next)===true;
}
