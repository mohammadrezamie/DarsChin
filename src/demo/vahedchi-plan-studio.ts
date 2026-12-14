import {DEMO_COURSES,DEMO_DAYS,getSelectedCourses,getDemoTimeConflicts,getDemoTotalUnits} from './course-planner';

/** An exact search over eight fictional courses only. Never use as an eligibility or enrollment solver. */
export type DemoPlanPreference='preserve'|'compact';
export type DemoPlanReaction='empty'|'conflict'|'clear'|'applied';
export const demoPlanTargets=[6,9,12,15,18] as const;
export type DemoPlanTarget=typeof demoPlanTargets[number];
export const quickPlanInitial=['math2','physics'] as const;
export const demoHandoffKind='vahedchi-demo-plan-v1';
const knownIds=new Set(DEMO_COURSES.map(c=>c.id));
export type DemoPlanOption={ids:string[];units:number;days:number;retained:number;added:string[];removed:string[]};
export function getDemoPlanReaction(ids:readonly string[],applied=false):DemoPlanReaction{
  if(!getSelectedCourses(ids).length)return 'empty';
  if(getDemoTimeConflicts(ids).length)return 'conflict';
  return applied?'applied':'clear';
}
export function normalizePlanTarget(value:unknown):DemoPlanTarget{
  return demoPlanTargets.find(t=>t===value)??12;
}
export function buildDemoPlanOptions(selected:readonly string[],targetValue:unknown,preference:DemoPlanPreference):DemoPlanOption[]{
  const target=normalizePlanTarget(targetValue),current=new Set(getSelectedCourses(selected).map(c=>c.id));
  const options:DemoPlanOption[]=[];
  // Hard bound: do not accidentally turn a public illustration into exponential production work.
  if(DEMO_COURSES.length>12)return [];
  for(let mask=1;mask<(1<<DEMO_COURSES.length);mask++){
    const courses=DEMO_COURSES.filter((_,i)=>Boolean(mask&(1<<i)));
    const ids=courses.map(c=>c.id),units=getDemoTotalUnits(ids);
    if(units>target||getDemoTimeConflicts(ids).length)continue;
    const retained=ids.filter(id=>current.has(id)).length;
    options.push({ids,units,days:new Set(courses.map(c=>c.day)).size,retained,added:ids.filter(id=>!current.has(id)),removed:[...current].filter(id=>!ids.includes(id))});
  }
  options.sort((a,b)=>(b.units-a.units)||
    (preference==='compact'?(a.days-b.days||b.retained-a.retained):(b.retained-a.retained||a.days-b.days))||
    (a.ids.join(',')<b.ids.join(',')?-1:a.ids.join(',')>b.ids.join(',')?1:0));
  return options.slice(0,3);
}
export function groupDemoPlan(ids:readonly string[]){
  const courses=getSelectedCourses(ids);
  return DEMO_DAYS.map(day=>({day,courses:courses.filter(c=>c.day===day).sort((a,b)=>a.start.localeCompare(b.start))})).filter(row=>row.courses.length>0);
}
export function makeDemoPlanHandoff(ids:readonly string[]){
  return {kind:demoHandoffKind,ids:getSelectedCourses(ids).map(c=>c.id)};
}
/** Router state is untrusted. Only the exact synthetic IDs are accepted; never persist automatically. */
export function readDemoPlanHandoff(state:unknown):string[]|null{
  if(!state||typeof state!=='object'||Array.isArray(state))return null;
  const candidate=state as {kind?:unknown;ids?:unknown};
  if(candidate.kind!==demoHandoffKind||!Array.isArray(candidate.ids)||candidate.ids.length>DEMO_COURSES.length)return null;
  const ids=Array.from(candidate.ids);
  if(!ids.every(id=>typeof id==='string'&&knownIds.has(id))||new Set(ids).size!==ids.length)return null;
  return getSelectedCourses(ids).map(c=>c.id);
}
