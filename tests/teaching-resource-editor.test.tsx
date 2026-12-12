import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {cloneTeachingResources,changeTeachingRole,updateTeachingResource,removeTeachingResource,newTeachingResource} from '../src/domain/teaching-resource-editor';
import {reviewDepartmentDraft,departmentCourses} from '../src/domain/department-offering-planner';
import {TeachingResourcesEditor} from '../src/components/TeachingResourcesEditor';
import {demoScope as scope,demoDepartmentCourses as courses,demoTeachingResources as resources,demoSections as sections} from '../src/demo/department-planner-fixture';
describe('detached teaching resource changes',()=>{
 it('copies nested fixture data without mutating original',()=>{
  const copied=cloneTeachingResources(resources);expect(copied).toEqual(resources);expect(copied[0].availability[0]).not.toBe(resources[0].availability[0]);
  const edited=updateTeachingResource(copied,'a',{maxWeeklyMinutes:60});
  expect(reviewDepartmentDraft(scope,courses,edited,sections).issues).toContainEqual({sectionId:'s1',code:'workload-exceeded'});
  expect(resources[0].maxWeeklyMinutes).toBe(360);
 });
 it('never infers permission from role and starts new members without authority',()=>{
  expect(newTeachingResource('new')).toMatchObject({role:'assistant',mayLead:false,maxWeeklyMinutes:null,eligibleCourseIds:[]});
  expect(changeTeachingRole(resources[0],'visiting')).toEqual({role:'visiting',mayLead:false});
  expect(changeTeachingRole(resources[2],'faculty')).toEqual({role:'faculty',mayLead:false});
 });
 it('prevents removal of assigned resources without deleting groups',()=>{
  const copied=cloneTeachingResources(resources);expect(removeTeachingResource(copied,sections,'a')).toBe(copied);
  expect(removeTeachingResource(copied,sections,'ta').map(r=>r.id)).toEqual(['a','b']);
  expect(sections).toHaveLength(2);
 });
 it('shows explicit role, permissions, availability, commitments and deletion guards',()=>{
  const html=renderToStaticMarkup(<TeachingResourcesEditor resources={resources} courses={departmentCourses(scope,courses)} sections={sections} onUpdate={()=>{}} onAdd={()=>{}} onRemove={()=>{}}/>);
  expect(html).toContain('مجوز صریح تدریس مستقل');
  expect(html).toContain('سقف دقیقه هفتگی');
  expect(html).toContain('زمان حضور');
  expect(html).toContain('تعهد قبلی');
  expect(html).not.toContain('درس عمومی نمونه');
  expect(html).toMatch(/aria-label="حذف منبع تدریس ۱"[^>]*disabled=""/);
 });
});
