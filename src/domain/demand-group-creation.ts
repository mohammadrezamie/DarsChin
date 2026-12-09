import {MAX_MULTI_COHORTS,type MultiCohortDraft} from './demand-multi-cohort';
import {matchesDemandGroupRead,type DemandGroupSummary} from '../utils/demand-group-lookup';

export type PlanSaveFields=Pick<MultiCohortDraft,
  'title'|'universityId'|'campusId'|'degreeLevelId'|'majorId'|'targetTermId'|'cohorts'
>;
export type GroupCreationTarget=PlanSaveFields&Pick<MultiCohortDraft,'id'|'revision'>;
export type InitialPlanSave={fields:PlanSaveFields;knownIds:ReadonlySet<string>;receiptId?:string};
type ObservedCreation={state:'not-created'}|{state:'linked';groupId:string;revision:number}|{state:'unverified'};
const equalIds=(a:unknown,b:readonly string[])=>Array.isArray(a)&&a.length===b.length&&b.every((id,i)=>a[i]===id);

const samePlanScope=(row:Partial<MultiCohortDraft>,target:Pick<PlanSaveFields,'universityId'|'campusId'|'degreeLevelId'|'majorId'|'targetTermId'>)=>
 row.universityId===target.universityId&&row.campusId===target.campusId&&row.degreeLevelId===target.degreeLevelId&&
 row.majorId===target.majorId&&row.targetTermId===target.targetTermId;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.trim()===id;
const revisionOneDraft=(row:Partial<MultiCohortDraft>,target:PlanSaveFields)=>row.revision===1&&row.createdSurveyGroupId===undefined&&
 typeof row.createdAt==='string'&&Number.isFinite(Date.parse(row.createdAt))&&
 typeof row.updatedAt==='string'&&Number.isFinite(Date.parse(row.updatedAt))&&
 samePlanScope(row,target)&&matchesPlanFields(row,target);

export function firstPlanReceiptId(row:Partial<MultiCohortDraft>|undefined,target:InitialPlanSave):string|undefined{
 return row&&validId(row.id)&&!target.knownIds.has(row.id)&&revisionOneDraft(row,target.fields)?row.id:undefined;
}

export function scopedPlanList(rows:unknown,scope:Pick<PlanSaveFields,'universityId'|'campusId'|'degreeLevelId'|'majorId'|'targetTermId'>):rows is MultiCohortDraft[]{
 if(!Array.isArray(rows))return false;
 const seen=new Set<string>();
 return rows.every(row=>{
  if(!row||!validId(row.id)||seen.has(row.id)||!samePlanScope(row,scope)||typeof row.title!=='string'||
   !Array.isArray(row.cohorts)||!row.cohorts.every((c:MultiCohortDraft['cohorts'][number])=>
    c&&validId(c.entryYearId)&&validId(c.curriculumId)&&Array.isArray(c.courseIds)&&c.courseIds.every(validId)&&
    (c.trackIds===undefined||Array.isArray(c.trackIds)&&c.trackIds.every(validId))&&
    c.recommendedMinimumByCourse&&typeof c.recommendedMinimumByCourse==='object'&&!Array.isArray(c.recommendedMinimumByCourse)))return false;
  seen.add(row.id);return true;
 });
}

/** A matching new row without a valid receipt still needs manual selection. */
export function observedInitialPlanSave(rows:unknown,target:InitialPlanSave):'verified'|'not-created'|'review'|'unverified'{
 if(!scopedPlanList(rows,target.fields))return 'unverified';
 const added=rows.filter(row=>!target.knownIds.has(row.id));
 if(target.receiptId&&added.some(row=>row.id===target.receiptId&&revisionOneDraft(row,target.fields)))return 'verified';
 return added.length?'review':'not-created';
}

function findScopedPlan(rows:unknown,target:GroupCreationTarget):Partial<MultiCohortDraft>|undefined{
 if(!Array.isArray(rows))return;
 const matches=rows.filter(row=>row?.id===target.id);
 if(matches.length!==1)return;
 const row=matches[0] as Partial<MultiCohortDraft>;
 if(!samePlanScope(row,target))return;
 return row;
}

function matchesPlanFields(row:Partial<MultiCohortDraft>,target:PlanSaveFields):boolean{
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

/** A verified newer snapshot is for review, not confirmation of our write. */
export function readConflictingPlanRevision(rows:unknown,target:GroupCreationTarget):MultiCohortDraft|undefined{
 if(!scopedPlanList(rows,target))return;
 const row=rows.find(item=>item.id===target.id);
 if(!row||!Number.isSafeInteger(row.revision)||row.revision<=target.revision||
  observedPlanRevision(rows,target)==='verified'||
  (row.createdSurveyGroupId!==undefined&&!validId(row.createdSurveyGroupId))||
  typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.updatedAt))||
  row.title.trim().length<5||row.title.length>160||row.cohorts.length<2||row.cohorts.length>MAX_MULTI_COHORTS||
  new Set(row.cohorts.map(cohort=>cohort.entryYearId)).size!==row.cohorts.length)return;
 if(!row.cohorts.every(cohort=>{
  const courses=new Set(cohort.courseIds),minimums=cohort.recommendedMinimumByCourse;
  return courses.size>0&&courses.size<=100&&courses.size===cohort.courseIds.length&&(cohort.trackIds?.length??0)<=1&&
   // A selected course can omit its threshold in an otherwise valid saved plan.
   Object.entries(minimums).every(([id,count])=>courses.has(id)&&Number.isSafeInteger(count)&&count>=0&&count<=500);
 }))return;
 return row;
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

export function groupMatchesCreatedPlan(group:DemandGroupSummary|undefined,groupId:string,target:Pick<PlanSaveFields,'title'|'cohorts'>):group is DemandGroupSummary{
 return !!group&&group.id===groupId&&group.title===target.title&&Array.isArray(group.surveys)&&
   group.surveys.length===target.cohorts.length&&group.surveys.every(s=>!!s)&&matchesDemandGroupRead(group,group)&&
   target.cohorts.every(cohort=>group.surveys.some(s=>s.entryYearId===cohort.entryYearId&&s.courseCount===cohort.courseIds.length));
}
