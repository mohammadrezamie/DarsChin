import type {MultiCohortDraft} from './demand-multi-cohort';
import {matchesDemandGroupRead,type DemandGroupSummary} from '../utils/demand-group-lookup';

export type GroupCreationTarget=Pick<MultiCohortDraft,
  'id'|'revision'|'title'|'universityId'|'campusId'|'degreeLevelId'|'majorId'|'targetTermId'|'cohorts'
>;
type ObservedCreation={state:'not-created'}|{state:'linked';groupId:string;revision:number}|{state:'unverified'};
const equalIds=(a:unknown,b:readonly string[])=>Array.isArray(a)&&a.length===b.length&&b.every((id,i)=>a[i]===id);

function findScopedPlan(rows:unknown,target:GroupCreationTarget):Partial<MultiCohortDraft>|undefined{
 if(!Array.isArray(rows))return;
 const matches=rows.filter(row=>row?.id===target.id);
 if(matches.length!==1)return;
 const row=matches[0] as Partial<MultiCohortDraft>;
 if(row.universityId!==target.universityId||row.campusId!==target.campusId||
   row.degreeLevelId!==target.degreeLevelId||row.majorId!==target.majorId||row.targetTermId!==target.targetTermId)return;
 return row;
}

function matchesPlanFields(row:Partial<MultiCohortDraft>,target:GroupCreationTarget):boolean{
 if(row.title!==target.title||!Array.isArray(row.cohorts)||row.cohorts.length!==target.cohorts.length)return false;
 return target.cohorts.every((choice,i)=>{
   const actual=row.cohorts?.[i],minimums=actual?.recommendedMinimumByCourse;
   return actual?.entryYearId===choice.entryYearId&&actual.curriculumId===choice.curriculumId&&
     equalIds(actual.courseIds,choice.courseIds)&&equalIds(actual.trackIds??[],choice.trackIds??[])&&
     !!minimums&&typeof minimums==='object'&&!Array.isArray(minimums)&&
     Object.keys(minimums).length===Object.keys(choice.recommendedMinimumByCourse).length&&
     Object.entries(choice.recommendedMinimumByCourse).every(([id,n])=>Object.hasOwn(minimums,id)&&minimums[id]===n);
 });
}

export function observedPlanRevision(rows:unknown,target:GroupCreationTarget):'unchanged'|'verified'|'unverified'{
 const row=findScopedPlan(rows,target);
 if(!row||row.createdSurveyGroupId!==undefined)return 'unverified';
 if((row.revision??1)===target.revision)return 'unchanged';
 return row.revision===target.revision+1&&matchesPlanFields(row,target)?'verified':'unverified';
}

export function observedGroupCreation(rows:unknown,target:GroupCreationTarget):ObservedCreation{
 const row=findScopedPlan(rows,target);
 if(!row||!matchesPlanFields(row,target))return {state:'unverified'};
 if(row.revision===target.revision&&row.createdSurveyGroupId===undefined)return {state:'not-created'};
 if(row.revision===target.revision+1&&typeof row.createdSurveyGroupId==='string'&&
   row.createdSurveyGroupId.trim()===row.createdSurveyGroupId&&row.createdSurveyGroupId.length>0){
   return {state:'linked',groupId:row.createdSurveyGroupId,revision:row.revision};
 }
 return {state:'unverified'};
}

export function groupMatchesCreatedPlan(group:DemandGroupSummary|undefined,groupId:string,target:GroupCreationTarget):group is DemandGroupSummary{
 return !!group&&group.id===groupId&&group.title===target.title&&Array.isArray(group.surveys)&&
   group.surveys.length===target.cohorts.length&&group.surveys.every(s=>!!s)&&matchesDemandGroupRead(group,group)&&
   target.cohorts.every(cohort=>group.surveys.some(s=>s.entryYearId===cohort.entryYearId&&s.courseCount===cohort.courseIds.length));
}
