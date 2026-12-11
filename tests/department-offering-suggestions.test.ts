import {describe,it,expect} from 'vitest';
import {suggestDepartmentSections} from '../src/domain/department-offering-suggestions';
import {demoScope as scope,demoDepartmentCourses as courses,demoTeachingResources as resources,demoSections as sections,demoSectionTemplates as templates} from '../src/demo/department-planner-fixture';
const input={scope,courses,resources,sections,templates};
describe('additive resource-aware offering proposals',()=>{
 it('fills known shortage without mutating saved groups or inferring unknown demand',()=>{
  const before=JSON.stringify(sections);
  const result=suggestDepartmentSections(input);
  expect(result.additions).toHaveLength(1);
  expect(result.additions[0]).toMatchObject({courseId:'circuits',instructorId:'a',capacity:30});
  expect(result.review.valid).toBe(true);
  expect(result.review.coverage.find(row=>row.courseId==='circuits')?.unmet).toBe(0);
  expect(result.reasons).toContainEqual({courseId:'lab',reason:'unknown-demand'});
  expect(JSON.stringify(sections)).toBe(before);
  expect(suggestDepartmentSections(input)).toEqual(result);
 });
 it('never invents template or availability',()=>{
  expect(suggestDepartmentSections({...input,templates:[]}).reasons).toContainEqual({courseId:'circuits',reason:'missing-template'});
  const constrained=resources.map(r=>r.id==='a'?{...r,maxWeeklyMinutes:120}:r);
  const result=suggestDepartmentSections({...input,resources:constrained});
  expect(result.additions).toEqual([]);
  expect(result.reasons).toContainEqual({courseId:'circuits',reason:'no-slot-found'});
 });
 it('requires review of invalid or unknown current capacity',()=>{
  expect(suggestDepartmentSections({...input,sections:[{...sections[0],instructorId:'missing'}]}).reasons[0].reason).toBe('draft-invalid');
  expect(suggestDepartmentSections({...input,sections:[{...sections[0],capacity:null}]}).reasons).toContainEqual({courseId:'circuits',reason:'unknown-capacity'});
 });
 it('honors explicit search budget and collision-free IDs',()=>{
  const bounded=suggestDepartmentSections({...input,maxAdded:0});
  expect(bounded.limited).toBe(true);expect(bounded.additions).toEqual([]);
  const existing=[{...sections[0],id:'proposal-1'},sections[1]];
  expect(suggestDepartmentSections({...input,sections:existing}).additions[0].id).toBe('proposal-2');
 });
});
