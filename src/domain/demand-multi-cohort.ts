import type { Course, Curriculum, EntryYear } from '../types';
import {resolveDemandCohortCharts,demandChoicesMatchCohortCharts,type DemandAudienceScope} from './demand-cohort-charts';
import type {DemandAssignment} from './demand-catalog';

export const MAX_MULTI_COHORTS=20;
export const MAX_MULTI_COHORT_DRAFTS_PER_SCOPE=50;
export type MultiCohortChoice={entryYearId:string;curriculumId:string;courseIds:string[];recommendedMinimumByCourse:Record<string,number>;trackIds?:string[]};
export type MultiCohortPlan=DemandAudienceScope&{targetTermId:string;cohorts:MultiCohortChoice[]};
export function preflightMultiCohortPlan(plan:MultiCohortPlan,charts:readonly Curriculum[],years:readonly Pick<EntryYear,'id'|'active'>[],assignments:readonly (DemandAssignment&{curriculumId:string})[],courses:readonly Pick<Course,'id'|'active'>[],tracks:ReadonlySet<string>,terms:readonly {id:string}[]){
 if(terms.filter(t=>t.id===plan.targetTermId).length!==1)return {ok:false,reason:'invalid-term'} as const;
 if(plan.cohorts.length<2||plan.cohorts.length>MAX_MULTI_COHORTS||plan.cohorts.some(c=>!c.courseIds.length||c.courseIds.length>100||(c.trackIds??[]).length>1||Object.values(c.recommendedMinimumByCourse).some(n=>!Number.isSafeInteger(n)||n<0||n>500)))return {ok:false,reason:'invalid-choices'} as const;
 const binding=resolveDemandCohortCharts(plan,plan.cohorts,charts,years,true);
 if(binding.ok===false)return {ok:false,reason:binding.reason} as const;
 if(!demandChoicesMatchCohortCharts(binding.chartsByCohort,plan.cohorts,assignments,courses,[],tracks))return {ok:false,reason:'invalid-choices'} as const;
 return {ok:true,cohorts:plan.cohorts.map(c=>({entryYearId:c.entryYearId,curriculumId:c.curriculumId,courseCount:c.courseIds.length})),uniqueCourseCount:new Set(plan.cohorts.flatMap(c=>c.courseIds)).size} as const;
}
export type MultiCohortPreflight=ReturnType<typeof preflightMultiCohortPlan>;

/** Planning-only record: not a DemandSurvey, and never an open student form. */
export type MultiCohortDraft=MultiCohortPlan&{id:string;title:string;createdAt:string;updatedAt:string;revision:number;createdSurveyGroupId?:string};
