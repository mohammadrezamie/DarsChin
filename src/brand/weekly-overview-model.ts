import {CLASS_WEEKDAYS,clockMinutes,normalizedClassDay} from '../domain/plan-conflicts';

export const WEEK_DISPLAY_START=7*60;
export const WEEK_DISPLAY_END=20*60;
export interface WeekOverviewEntry{
 day?:string|null;start?:string|null;end?:string|null;conflict?:boolean;
}

/** Occupied minutes are a union, not the sum of overlapping lessons. Only
 * intervals inside the existing timetable ruler participate; outside and
 * unknown intervals remain in the separate off-grid list. */
export function summarizeVisibleWeek(entries:readonly WeekOverviewEntry[]){
 const grouped=CLASS_WEEKDAYS.map(day=>({day,intervals:[] as {start:number;end:number;conflict:boolean}[]}));
 let outside=0;
 for(const entry of entries){
  const day=normalizedClassDay(entry.day),start=clockMinutes(entry.start??''),end=clockMinutes(entry.end??'');
  const group=grouped.find(row=>row.day===day);
  if(!group||start===null||end===null||start>=end||start<WEEK_DISPLAY_START||end>WEEK_DISPLAY_END){outside++;continue;}
  group.intervals.push({start,end,conflict:entry.conflict===true});
 }
 const days=grouped.map(({day,intervals})=>{
  intervals.sort((a,b)=>a.start-b.start||a.end-b.end);
  let minutes=0,frontier=0;
  for(const item of intervals){
   minutes+=Math.max(0,item.end-Math.max(item.start,frontier));
   frontier=Math.max(frontier,item.end);
  }
  return {day,count:intervals.length,minutes,conflicts:intervals.filter(item=>item.conflict).length};
 });
 return {days,outside,visible:entries.length-outside,occupiedMinutes:days.reduce((sum,row)=>sum+row.minutes,0),
  daysWithClasses:days.filter(row=>row.count>0).length};
}

/** Decorative grouping only. Labels and conflict text always carry meaning. */
export function weekCourseTone(title:string):'iris'|'mint'|'sand'|'sky'{
 let hash=0;
 for(const c of title.normalize('NFC'))hash=(Math.imul(hash,31)+c.codePointAt(0)!)>>>0;
 return (['iris','mint','sand','sky'] as const)[hash%4];
}
