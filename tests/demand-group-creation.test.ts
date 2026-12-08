import {describe,expect,it} from 'vitest';
import {groupMatchesCreatedPlan,observedGroupCreation,type GroupCreationTarget} from '../src/domain/demand-group-creation';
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
