import {describe,expect,it} from 'vitest';
import {groupMatchesCreatedPlan,observedGroupCreation,observedPlanRevision,readConflictingPlanRevision,observedInitialPlanSave,firstPlanReceiptId,type GroupCreationTarget} from '../src/domain/demand-group-creation';
import type {DemandGroupSummary} from '../src/utils/demand-group-lookup';

const target:GroupCreationTarget={id:'plan-a',revision:4,title:'Cohort drafts',universityId:'u',campusId:'c',
 degreeLevelId:'degree',majorId:'major',targetTermId:'term',
 cohorts:['a','b'].map(cohort=>({entryYearId:cohort,curriculumId:'chart-'+cohort,courseIds:['course-'+cohort],
  recommendedMinimumByCourse:{['course-'+cohort]:3},trackIds:cohort==='a'?['track-a']:[]})),
};
const linked={...target,revision:5,createdSurveyGroupId:'group-a'};
const group:DemandGroupSummary={id:'group-a',title:target.title,status:'DRAFT',surveys:target.cohorts.map(c=>({
 id:'survey-'+c.entryYearId,title:'Cohort '+c.entryYearId,status:'DRAFT',entryYearId:c.entryYearId,courseCount:c.courseIds.length,
}))};

describe('confirming multi-cohort group creation',()=>{
 it('distinguishes an unchanged plan from the exact linked next revision',()=>{
  expect(observedGroupCreation([target],target)).toEqual({state:'not-created'});
  expect(observedGroupCreation([linked],target)).toEqual({state:'linked',groupId:'group-a',revision:5});
  for(const rows of [undefined,[],[linked,linked],[{...linked,id:'other'}],[{...linked,campusId:'other'}],
   [{...linked,revision:4}],[{...linked,revision:6}],[{...linked,createdSurveyGroupId:' '}],
   [{...linked,cohorts:[{...target.cohorts[0],trackIds:[]},target.cohorts[1]]}],
   [{...linked,cohorts:[{...target.cohorts[0],recommendedMinimumByCourse:{'course-a':6}},target.cohorts[1]]}],
  ])expect(observedGroupCreation(rows,target)).toEqual({state:'unverified'});
 });
 it('requires the linked group, same cohort counts and consistent individual states',()=>{
  expect(groupMatchesCreatedPlan(group,'group-a',target)).toBe(true);
  expect(groupMatchesCreatedPlan(group,'group-b',target)).toBe(false);
  for(const observed of [
   {...group,surveys:[group.surveys[0]]},
   {...group,surveys:[group.surveys[0],group.surveys[0]]},
   {...group,surveys:[group.surveys[0],{...group.surveys[1],courseCount:2}]},
   {...group,surveys:[group.surveys[0],{...group.surveys[1],status:'OPEN' as const}]},
  ])expect(groupMatchesCreatedPlan(observed,'group-a',target)).toBe(false);
 });
});

describe('confirming an existing multi-cohort plan edit',()=>{
 const old={...target,title:'Previous title'};
 const saved={...target,revision:target.revision+1};
 it('distinguishes the old revision from exact confirmation of submitted fields',()=>{
  expect(observedPlanRevision([old],target)).toBe('unchanged');
  expect(observedPlanRevision([saved],target)).toBe('verified');
 });
 it('does not trust unrelated, duplicate, materialized or unexpectedly revised plans',()=>{
  for(const rows of [undefined,[],[saved,saved],[{...saved,id:'other'}],[{...saved,majorId:'other'}],
   [{...saved,createdSurveyGroupId:'group-a'}],[{...saved,revision:6}],[{...saved,title:'Previous title'}],
   [{...saved,cohorts:[{...target.cohorts[0],courseIds:['wrong']},target.cohorts[1]]}],
  ])expect(observedPlanRevision(rows,target)).toBe('unverified');
 });
});

describe('confirming the first multi-cohort plan save',()=>{
 const attempt={fields:target,knownIds:new Set(['old-plan'])};
 const saved={...target,id:'new-plan',revision:1,createdAt:'2026-12-08T11:00:00Z',updatedAt:'2026-12-08T11:00:00Z'};
 const previous={...saved,id:'old-plan'};
 it('requires a new receipt that matches the exact plan and a matching new list record',()=>{
  const receiptId=firstPlanReceiptId(saved,attempt);
  expect(receiptId).toBe('new-plan');
  expect(firstPlanReceiptId(previous,attempt)).toBeUndefined();
  expect(firstPlanReceiptId({...saved,title:'Old title'},attempt)).toBeUndefined();
  expect(firstPlanReceiptId({...saved,revision:2},attempt)).toBeUndefined();
  expect(observedInitialPlanSave([previous,saved],{...attempt,receiptId})).toBe('verified');
  expect(observedInitialPlanSave([previous],{...attempt,receiptId})).toBe('not-created');
  expect(observedInitialPlanSave([previous,{...saved,revision:2}],{...attempt,receiptId})).toBe('review');
 });
 it('never chooses a new plan without a receipt and does not trust a malformed scope or duplicate ID',()=>{
  expect(observedInitialPlanSave([saved],attempt)).toBe('review');
  expect(observedInitialPlanSave([{...saved,majorId:'other'}],attempt)).toBe('unverified');
  expect(observedInitialPlanSave([saved,saved],attempt)).toBe('unverified');
  expect(observedInitialPlanSave([{...saved,cohorts:[{}]}],attempt)).toBe('unverified');
  expect(observedInitialPlanSave(undefined,attempt)).toBe('unverified');
 });
});

describe('reviewing a confirmed conflicting plan revision',()=>{
 const snapshot={...target,title:'A different saved title',revision:target.revision+1,
  createdAt:'2026-12-08T11:00:00Z',updatedAt:'2026-12-08T11:01:00Z'};
 it('returns a newer scoped review snapshot without confirming the rejected write',()=>{
  expect(observedPlanRevision([snapshot],target)).toBe('unverified');
  expect(readConflictingPlanRevision([snapshot],target)).toEqual(snapshot);
  const later={...snapshot,revision:6,title:target.title};
  expect(readConflictingPlanRevision([later],target)).toEqual(later);
  const used={...snapshot,createdSurveyGroupId:'group-a'};
  expect(readConflictingPlanRevision([used],target)).toEqual(used);
  const optionalThresholds={...snapshot,cohorts:[{...target.cohorts[0],recommendedMinimumByCourse:{}},target.cohorts[1]]};
  expect(readConflictingPlanRevision([optionalThresholds],target)).toEqual(optionalThresholds);
 });
 it('does not reclassify the exact receipt or trust absent, old or malformed rows',()=>{
  const changed=(override:Partial<typeof target.cohorts[number]>)=>({...snapshot,cohorts:[{...target.cohorts[0],...override},target.cohorts[1]]});
  for(const rows of [undefined,[],[snapshot,snapshot],[{...snapshot,targetTermId:'other'}],
   [{...snapshot,revision:target.revision}],[{...snapshot,revision:4.5}],
   [{...snapshot,title:target.title}],[{...snapshot,updatedAt:'unknown'}],
   [{...snapshot,createdSurveyGroupId:' '}],[changed({courseIds:[]})],
   [changed({recommendedMinimumByCourse:{'course-a':501}})],[changed({recommendedMinimumByCourse:{'other-course':3}})],[changed({entryYearId:target.cohorts[1].entryYearId})],
  ])expect(readConflictingPlanRevision(rows,target)).toBeUndefined();
 });
});
