import {describe,it,expect} from 'vitest';
import {publicWeekLayout,publicWeekTimeLabel} from '../src/brand/public-week-layout';
import {DEMO_COURSES,type DemoCourse} from '../src/demo/course-planner';
describe('public timetable interval layout',()=>{
 it('uses a common hour axis and separate lanes for truly overlapping events',()=>{
  const saturday=publicWeekLayout(DEMO_COURSES)[0].events;
  expect(saturday.map(e=>[e.course.id,e.top,e.height,e.lane,e.lanes])).toEqual([['math2',0,25,0,2],['circuits',12.5,25,1,2]]);
  const sunday=publicWeekLayout(DEMO_COURSES)[1].events[0];expect(sunday.top).toBe(25);expect(sunday.lanes).toBe(1);
 });
 it('keeps adjacent and disconnected intervals full width and supports minute precision',()=>{
  const c=(id:string,start:string,end:string):DemoCourse=>({...DEMO_COURSES[0],id,start,end});
  const result=publicWeekLayout([c('a','08:30','09:30'),c('b','09:30','10:00'),c('c','11:00','12:00')])[0].events;
  expect(result.map(e=>[e.top,e.height,e.lane,e.lanes])).toEqual([[6.25,12.5,0,1],[18.75,6.25,0,1],[37.5,12.5,0,1]]);
 });
 it('allocates peak lanes within a connected interval group and rejects invalid geometry',()=>{
  const c=(id:string,start:string,end:string):DemoCourse=>({...DEMO_COURSES[0],id,start,end});
  const result=publicWeekLayout([c('a','08:00','11:00'),c('b','09:00','10:00'),c('c','09:30','12:00'),c('d','12:00','13:00'),c('bad','14:00','13:00')])[0].events;
  expect(result.map(e=>[e.course.id,e.lane,e.lanes])).toEqual([['a',0,3],['b',1,3],['c',2,3],['d',0,1]]);
  expect(publicWeekTimeLabel(480)).toBe('08:00');expect(publicWeekTimeLabel(960)).toBe('16:00');
 });
});
