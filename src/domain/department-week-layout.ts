import {CLASS_WEEKDAYS} from './plan-conflicts';
import type {reviewDepartmentDraft} from './department-offering-planner';
export type DepartmentWeekDay=ReturnType<typeof reviewDepartmentDraft>['timetable'][number];
export type DepartmentWeekSession=DepartmentWeekDay['sessions'][number];
/** Seven-day continuous geometry. Half-open intervals reuse lanes at exact
 * boundaries. Width is based on actual simultaneous sections, not a cap.
 * Invalid-resource sessions remain visible; this does not validate clashes. */
export function layoutDepartmentWeek(days:readonly DepartmentWeekDay[]){
 const sessions=days.flatMap(day=>day.sessions);
 const start=Math.min(8*60,...sessions.map(s=>Math.floor(s.start/60)*60));
 const end=Math.max(19*60,...sessions.map(s=>Math.ceil(s.end/60)*60));
 return {start,end,days:CLASS_WEEKDAYS.map(day=>{
  const daily=days.filter(d=>d.day===day).flatMap(d=>d.sessions).slice().sort((a,b)=>a.start-b.start||a.end-b.end||a.sectionId.localeCompare(b.sectionId)||a.index-b.index);
  const ends:number[]=[];
  const blocks=daily.map(session=>{
   let lane=ends.findIndex(t=>t<=session.start);
   if(lane<0)lane=ends.length;
   ends[lane]=session.end;
   return {...session,lane,offset:session.start-start,duration:session.end-session.start};
  });
  return {day,lanes:Math.max(1,ends.length),blocks};
 })};
}
