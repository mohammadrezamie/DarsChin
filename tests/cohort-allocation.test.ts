import {describe,it,expect} from 'vitest';
import {reviewCohortAllocations,suggestNextCohortAllocation,previewCohortAllocationBatch,type CohortAllocation} from '../src/domain/cohort-allocation';
import {intakeCourses as courses} from '../src/demo/cohort-allocation-fixture';
const first=(id='p',quota=50):CohortAllocation=>({id,name:id,quota,selections:Object.fromEntries(courses.map(c=>[c.id,c.groups[0].id]))});
describe('new intake shared allocation',()=>{
 it('generates eight complete 50-seat packages without exceeding group capacity',()=>{
  const patterns:CohortAllocation[]=[];
  for(let i=0;i<8;i++){
   const result=suggestNextCohortAllocation(courses,400,patterns,50);expect(result.option).not.toBeNull();
   patterns.push({id:'p'+i,name:'p'+i,quota:50,selections:Object.fromEntries(result.option!.selections.map(x=>[x.courseId,x.groupId]))});
  }
  const review=reviewCohortAllocations(courses,400,patterns);
  expect(review).toMatchObject({allocated:400,ready:400,unallocated:0,readyForHandoff:true});
  expect(review.groups.every(g=>g.remaining!==null&&g.remaining>=0)).toBe(true);
  expect(suggestNextCohortAllocation(courses,400,patterns,50).status).toBe('blocked');
 });
 it('counts shared section capacity across patterns and blocks overbooking',()=>{
  const patterns=[first('p1',60),first('p2',50)];
  const review=reviewCohortAllocations(courses,400,patterns);
  expect(review.groups.find(g=>g.groupId==='math-1')?.remaining).toBe(-10);
  expect(review.rows.every(r=>r.issues.includes('capacity-exceeded'))).toBe(true);
  expect(review.readyForHandoff).toBe(false);
 });
 it('does not drop a required course when a manual pattern is incomplete',()=>{
  const p=first();const {math,...rest}=p.selections;
  const review=reviewCohortAllocations(courses,400,[{...p,selections:rest}]);
  expect(review.rows[0].issues).toContain('missing-course');
  expect(review.ready).toBe(0);
  expect(review.groups.find(g=>g.groupId==='physics-1')?.allocated).toBe(50);
 });
 it('blocks unknown capacity and exam timing from handoff',()=>{
  const changed=courses.map(c=>c.id==='math'?{...c,groups:c.groups.map(g=>({...g,remainingSeats:null,exam:'unknown' as const}))}:c);
  const review=reviewCohortAllocations(changed,400,[first()]);
  expect(review.rows[0].issues).toContain('capacity-unknown');expect(review.rows[0].issues).toContain('exam-unknown');
  expect(suggestNextCohortAllocation(changed,400,[],50).option).toBeNull();
 });
 it('checks conflicts inside a pattern and never applies them across different patterns',()=>{
  const changed=courses.map(c=>c.id==='physics'?{...c,groups:c.groups.map(g=>({...g,sessions:courses[0].groups[0].sessions}))}:c);
  expect(reviewCohortAllocations(changed,400,[first()]).rows[0].issues).toContain('schedule-conflict');
  expect(reviewCohortAllocations(courses,400,[first('p1'),first('p2')]).readyForHandoff).toBe(true);
 });
 it('blocks total quota beyond intake and reports partial coverage explicitly',()=>{
  expect(reviewCohortAllocations(courses,40,[first()]).global).toContain('cohort-exceeded');
  expect(reviewCohortAllocations(courses,400,[first()])).toMatchObject({ready:50,unallocated:350,readyForHandoff:true});
 });
});

it('chooses a complete-exam alternative instead of the earlier incomplete group',()=>{
 const mixed=courses.map(c=>c.id==='math'?{...c,groups:c.groups.map((g,i)=>i===0?{...g,exam:'unknown' as const}:g)}:c);
 const result=suggestNextCohortAllocation(mixed,400,[],50);
 expect(result.option?.examInformationComplete).toBe(true);
 expect(result.option?.selections.find(s=>s.courseId==='math')?.groupId).not.toBe('math-1');
});
it('previews eight packages, leaves the input untouched and explicitly shrinks the final package',()=>{
 const patterns:CohortAllocation[]=[];
 const batch=previewCohortAllocationBatch(courses,375,patterns,50);
 expect(batch.additions.map(p=>p.quota)).toEqual([50,50,50,50,50,50,50,25]);
 expect(batch.review).toMatchObject({ready:375,unallocated:0,readyForHandoff:true});
 expect(patterns).toEqual([]);
 expect(previewCohortAllocationBatch(courses,400,[first('batch-1')],50,1).additions[0].id).toBe('batch-2');
});
it('does not propose through invalid existing patterns or exceed batch limit',()=>{
 expect(previewCohortAllocationBatch(courses,400,[first('x',101)],50).additions).toEqual([]);
 expect(previewCohortAllocationBatch(courses,400,[],50,2).additions).toHaveLength(2);
});
