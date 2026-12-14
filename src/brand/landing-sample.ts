import {DEMO_COURSES,DEMO_DAYS,DEMO_INITIAL_IDS,getSelectedCourses,getDemoTimeConflicts,getDemoTotalUnits,normalizeDemoSelection} from '../demo/course-planner';
import type {PashoCue} from './pasho-state';

/** Ephemeral public preview state: never read/write a real or demo account plan. */
export function landingSample(ids:readonly string[]){
 const selection=normalizeDemoSelection([...ids]);
 const courses=getSelectedCourses(selection),conflicts=getDemoTimeConflicts(selection);
 const conflictIds=new Set(conflicts.flatMap(({first,second})=>[first.id,second.id]));
 const days=DEMO_DAYS.map(day=>({day,count:courses.filter(c=>c.day===day).length,
  conflict:courses.some(c=>c.day===day&&conflictIds.has(c.id))}));
 const status=selection.length===0?'empty':conflicts.length?'conflict':'clear';
 return {selection,courses,conflicts,conflictIds,days,status,units:getDemoTotalUnits(selection)};
}
export function toggleLandingCourse(ids:readonly string[],id:string):string[]{
 const current=normalizeDemoSelection([...ids]);
 if(!DEMO_COURSES.some(course=>course.id===id))return current;
 return current.includes(id)?current.filter(value=>value!==id):[...current,id];
}
export const initialLandingSample=()=>[...DEMO_INITIAL_IDS];
export function landingSampleCue(ids:readonly string[]):PashoCue{
 const {status}=landingSample(ids);
 if(status==='empty')return {mood:'guide',message:'از یک درس نمونه شروع کن.'};
 if(status==='conflict')return {mood:'review',message:'ساعت‌های هم‌زمان را در همین نمونه بررسی کن.'};
 return {mood:'thinking',message:'در این نمونه تداخل ساعت کلاس شناسایی نشد.'};
}
