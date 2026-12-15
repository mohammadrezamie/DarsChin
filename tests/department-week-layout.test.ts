import {describe,it,expect} from 'vitest';
import {layoutDepartmentWeek,type DepartmentWeekSession} from '../src/domain/department-week-layout';
const session=(i:number,start:number,end:number):DepartmentWeekSession=>({sectionId:'s'+i,courseId:'c',instructorId:'t'+i,index:0,start,end,valid:true});
describe('continuous department week',()=>{
 it('preserves ten simultaneous sections, seven days, exact time and adjacent lane reuse',()=>{
  const sessions=[...Array.from({length:10},(_,i)=>session(i,480,630)),session(10,630,680)];
  const week=layoutDepartmentWeek([{day:'شنبه',sessions}]);expect(week.days).toHaveLength(7);
  expect(week.days[0].lanes).toBe(10);expect(week.days[0].blocks).toHaveLength(11);
  expect(new Set(week.days[0].blocks.slice(0,10).map(s=>s.lane)).size).toBe(10);
  expect(week.days[0].blocks[10]).toMatchObject({lane:0,offset:150,duration:50});
 });
 it('does not drop early, late, invalid-resource or repeated multi-session rows',()=>{
  const week=layoutDepartmentWeek([{day:'جمعه',sessions:[{...session(0,360,400),valid:false},{...session(0,1260,1320),index:1}]}]);
  expect(week.start).toBe(360);expect(week.end).toBe(1320);expect(week.days[6].blocks).toHaveLength(2);expect(week.days[6].blocks[0].valid).toBe(false);
 });
});
