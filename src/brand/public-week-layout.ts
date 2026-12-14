import {DEMO_DAYS,type DemoCourse} from '../demo/course-planner';

export const publicWeekStart=8*60;
export const publicWeekEnd=16*60;
export const publicWeekHours=Array.from({length:5},(_,i)=>publicWeekStart+i*120);
const minute=(value:string)=>{const [hour,min]=value.split(':').map(Number);return hour*60+min;};
export type PublicWeekEvent={course:DemoCourse;start:number;end:number;lane:number;lanes:number;top:number;height:number};

/** Lay out actual local fixture intervals. Adjacent intervals do not overlap;
 * connected overlap groups share their peak lane count. No eligibility inference. */
export function publicWeekLayout(courses:readonly DemoCourse[]){
 return DEMO_DAYS.map(day=>{
  const ordered=courses.filter(c=>c.day===day).map(course=>({course,start:minute(course.start),end:minute(course.end)}))
   .filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=publicWeekStart&&c.end<=publicWeekEnd&&c.start<c.end)
   .sort((a,b)=>a.start-b.start||a.end-b.end||a.course.id.localeCompare(b.course.id));
  const events:PublicWeekEvent[]=[];
  let group:PublicWeekEvent[]=[],ends:number[]=[],groupEnd=-Infinity;
  const flush=()=>{for(const event of group)event.lanes=ends.length;group=[];ends=[];groupEnd=-Infinity;};
  for(const entry of ordered){
   if(entry.start>=groupEnd)flush();
   let lane=ends.findIndex(end=>end<=entry.start);
   if(lane===-1)lane=ends.length;
   ends[lane]=entry.end;groupEnd=Math.max(groupEnd,entry.end);
   const event={...entry,lane,lanes:1,top:100*(entry.start-publicWeekStart)/(publicWeekEnd-publicWeekStart),height:100*(entry.end-entry.start)/(publicWeekEnd-publicWeekStart)};
   group.push(event);events.push(event);
  }
  flush();
  return {day,events};
 });
}
export function publicWeekTimeLabel(minute:number){return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');}
