import {describe,it,expect} from 'vitest';
import {departmentCourses,reviewDepartmentDraft} from '../src/domain/department-offering-planner';
import {demoScope,demoDepartmentCourses as courses,demoTeachingResources as resources,demoSections as sections} from '../src/demo/department-planner-fixture';
const review=(draft=sections,faculty=resources)=>reviewDepartmentDraft(demoScope,courses,faculty,draft);
describe('department offering resource planning',()=>{
 it('excludes general and other department/degree courses explicitly',()=>{
  expect(departmentCourses(demoScope,[...courses,{...courses[0],id:'external',ownerMajorId:'other'},{...courses[0],id:'graduate',degreeLevelId:'master'}]).map(c=>c.id)).toEqual(['circuits','signals','lab']);
 });
 it('allows simultaneous classes with different instructors',()=>{
  expect(review().valid).toBe(true);
  expect(review().timetable[0].sessions).toHaveLength(2);
  expect(review().coverage.find(c=>c.courseId==='circuits')).toMatchObject({demand:56,capacity:30,unmet:26});
  expect(review().coverage.find(c=>c.courseId==='lab')).toMatchObject({demand:null,unmet:null});
 });
 it('rejects actual instructor overlap including same course sections',()=>{
  const result=review([...sections,{...sections[0],id:'s3'}]);
  expect(result.issues.filter(x=>x.code==='instructor-overlap').map(x=>x.sectionId)).toEqual(['s3','s1']);
  expect(result.coverage[0].capacity).toBeNull();
 });
 it('checks prior commitments and actual duration, not course credits',()=>{
  const result=review([{...sections[1],sessions:[{day:'دوشنبه',start:'10:00',end:'12:00'}]}]);
  expect(result.issues.some(x=>x.code==='instructor-overlap')).toBe(true);
  expect(result.workloads.find(x=>x.resourceId==='b')).toMatchObject({planned:120,committed:60,total:180,limit:300});
 });
 it('rejects assistant lead without explicit permission and excluded course',()=>{
  expect(review([{...sections[0],courseId:'lab',instructorId:'ta'}]).issues.map(x=>x.code)).toContain('instructor-not-authorized');
  expect(review([{...sections[0],courseId:'general'}]).issues.map(x=>x.code)).toContain('course-outside-scope');
 });
 it('flags unknown availability, limit and capacity without invented values',()=>{
  const result=review([{...sections[0],capacity:null}],resources.map(x=>x.id==='a'?{...x,maxWeeklyMinutes:null,availability:[]}:x));
  expect(result.issues.map(x=>x.code)).toContain('outside-availability');
  expect(result.issues.map(x=>x.code)).toContain('workload-unknown');
  expect(result.coverage[0].capacity).toBeNull();
 });
 it('checks multi-session workload, permits adjacent time and rejects invalid time',()=>{
  const result=review([{...sections[0],sessions:[{day:'شنبه',start:'08:00',end:'12:00'},{day:'شنبه',start:'12:00',end:'15:00'}]}]);
  expect(result.issues.map(x=>x.code)).toEqual(['workload-exceeded']);
  expect(review([{...sections[0],sessions:[{day:'شنبه',start:'10:00',end:'09:00'}]}]).issues.map(x=>x.code)).toContain('invalid-time');
 });
});

it('distinguishes an editable resource-valid draft from one ready for review',()=>{
 expect(review()).toMatchObject({valid:true,readyForReview:true,unconfirmedCapacityCount:0});
 expect(review([])).toMatchObject({valid:true,readyForReview:false,unconfirmedCapacityCount:0});
 expect(review([{...sections[0],capacity:null}])).toMatchObject({valid:true,readyForReview:false,unconfirmedCapacityCount:1});
 expect(review([{...sections[0],capacity:0}])).toMatchObject({valid:false,readyForReview:false,unconfirmedCapacityCount:1});
});

it('keeps section count targets independent of seat demand and excludes invalid sections',()=>{
 const result=review();expect(result.coverage[0]).toMatchObject({requiredSections:2,validSectionCount:1,remainingSections:1,excessSections:0,unmet:26});
 const countOnly=reviewDepartmentDraft(demoScope,courses.map(c=>c.id==='circuits'?{...c,demand:null,requiredSections:0}:c),resources,sections);
 expect(countOnly.coverage[0]).toMatchObject({unmet:null,remainingSections:0,excessSections:1});
 expect(review([{...sections[0],instructorId:'missing'}]).coverage[0]).toMatchObject({validSectionCount:0,remainingSections:2});
});
it('unions adjacent availability without bridging a real gap and verifies external affiliation separately from role',()=>{
 const windows=[{day:'شنبه',start:'08:00',end:'09:00'},{day:'شنبه',start:'09:00',end:'10:00'}];
 const external=resources.map(r=>r.id==='a'?{...r,role:'unknown' as const,affiliation:'external' as const,externalDepartment:'ریاضی',availability:windows}:r);
 expect(review(sections,external).valid).toBe(true);
 expect(review(sections,external.map(r=>r.id==='a'?{...r,externalDepartment:''}:r)).issues.map(i=>i.code)).toContain('resource-data-invalid');
 expect(review(sections,external.map(r=>r.id==='a'?{...r,availability:[windows[0],{...windows[1],start:'09:01'}]}:r)).issues.map(i=>i.code)).toContain('outside-availability');
 expect(review([{...sections[0],courseId:'general'}],external).issues.map(i=>i.code)).toContain('course-outside-scope');
});
