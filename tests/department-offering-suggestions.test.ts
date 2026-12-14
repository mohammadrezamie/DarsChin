import {describe,it,expect} from 'vitest';
import {suggestDepartmentSections,compareDepartmentProposals} from '../src/domain/department-offering-suggestions';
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

 describe('explicit multi-session templates and alternatives',()=>{
 it('assigns every declared duration on distinct days and counts seats only once',()=>{
  const result=suggestDepartmentSections(input);const proposal=result.additions[0];
  expect(proposal.sessions).toHaveLength(2);expect(new Set(proposal.sessions.map(s=>s.day)).size).toBe(2);
  expect(result.review.coverage.find(row=>row.courseId==='circuits')?.capacity).toBe(60);
  expect(result.review.workloads.find(w=>w.resourceId==='a')?.planned).toBe(240);
 });
 it('never applies a partial section when a distinct second day is unavailable',()=>{
  const faculty=resources.map(r=>r.id==='a'?{...r,availability:r.availability.slice(0,1)}:r);
  const result=suggestDepartmentSections({...input,resources:faculty});
  expect(result.additions).toEqual([]);expect(result.reasons).toContainEqual({courseId:'circuits',reason:'no-slot-found'});
 });
 it('compares independent valid early and late proposals without changing the draft',()=>{
  const before=JSON.stringify(sections),options=compareDepartmentProposals(input);
  expect(options.map(o=>o.strategy)).toEqual(['earliest','latest']);
  expect(options.every(o=>o.result.review.valid)).toBe(true);
  expect(options[0].result.additions[0].sessions).not.toEqual(options[1].result.additions[0].sessions);
  expect(JSON.stringify(sections)).toBe(before);
 });
 it('rejects empty or malformed session templates',()=>{
  const result=suggestDepartmentSections({...input,templates:[{courseId:'circuits',capacity:30,sessionDurations:[],distinctDays:true}]});
  expect(result.additions).toEqual([]);expect(result.reasons).toContainEqual({courseId:'circuits',reason:'missing-template'});
 });
 });

it('fills explicit section count even when known seats already cover demand or demand is unknown',()=>{
 for(const demand of [1,null]){
 const result=suggestDepartmentSections({...input,courses:courses.map(c=>c.id==='circuits'?{...c,demand,requiredSections:2}:c)});
 expect(result.additions).toHaveLength(1);expect(result.review.coverage[0].remainingSections).toBe(0);
 }
});
it('can schedule through adjacent confirmed availability windows, not through gaps',()=>{
 const faculty=resources.map(r=>r.id==='a'?{...r,availability:[{day:'شنبه',start:'08:00',end:'09:00'},{day:'شنبه',start:'09:00',end:'10:00'},{day:'دوشنبه',start:'08:00',end:'08:30'},{day:'دوشنبه',start:'08:30',end:'09:00'}]}:r);
 const result=suggestDepartmentSections({...input,resources:faculty,sections:[]});
 expect(result.additions.some(s=>s.courseId==='circuits')).toBe(true);
});


it('uses only complete fixed slots and accounts for occupied break time without replacing earlier groups',()=>{
 const rule={credits:3,minutesPerCredit:50,start:'08:00',end:'18:30',breakRule:{kind:'interval' as const,start:'12:10',end:'12:40'},verified:true};
 const template={courseId:'circuits',capacity:30,sessionMinutes:150,fixedSlotRule:{rule,days:['دوشنبه']}};
 const faculty=resources.map(r=>r.id==='a'?{...r,availability:[...r.availability.filter(w=>w.day==='شنبه'),{day:'دوشنبه',start:'10:00',end:'13:30'}]}:r);
 const result=suggestDepartmentSections({...input,resources:faculty,templates:[template]});
 expect(result.additions[0].sessions).toEqual([{day:'دوشنبه',start:'10:30',end:'13:30'}]);
 expect(result.review.workloads.find(w=>w.resourceId==='a')?.planned).toBe(300);
 expect(result.review.valid).toBe(true);
 const blocked=suggestDepartmentSections({...input,resources:faculty.map(r=>r.id==='a'?{...r,maxWeeklyMinutes:299}:r),templates:[template]});
 expect(blocked.additions).toEqual([]);
 const unverified=suggestDepartmentSections({...input,templates:[{...template,fixedSlotRule:{...template.fixedSlotRule,rule:{...rule,verified:false}}}]});
 expect(unverified.additions).toEqual([]);expect(unverified.reasons).toContainEqual({courseId:'circuits',reason:'unverified-slot-rule'});
 const unknown=suggestDepartmentSections({...input,templates:[{...template,fixedSlotRule:{...template.fixedSlotRule,rule:{...rule,end:null,draftEnd:'18:30'}}}]});
 expect(unknown.additions).toEqual([]);expect(unknown.reasons).toContainEqual({courseId:'circuits',reason:'unverified-slot-rule'});
});
