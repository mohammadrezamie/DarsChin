import {DEMO_COURSES,DEMO_DAYS,getSelectedCourses,getDemoTotalUnits,getDemoTimeConflicts,type DemoDay} from './course-planner';
import {normalizePlanTarget,type DemoPlanOption,type DemoPlanPreference} from './vahedchi-plan-studio';

export type StudioConstraints={required:readonly string[];unavailableDays:readonly DemoDay[]};
export type StudioIssue='required-conflict'|'required-over-target'|'required-unavailable'|'no-courses';
export type StudioOption=DemoPlanOption&{gapMinutes:number;classMinutes:number};
export type StudioResult={options:StudioOption[];issues:StudioIssue[];examined:number;feasible:number};
const minutes=(value:string)=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
/** Measures idle time between the union of class intervals, never counting overlaps twice. */
export function measureStudioWeek(ids:readonly string[]){
  const rows=getSelectedCourses(ids);
  let gapMinutes=0,classMinutes=0,days=0;
  for(const day of DEMO_DAYS){
    const intervals=rows.filter(c=>c.day===day).map(c=>[minutes(c.start),minutes(c.end)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    if(!intervals.length)continue;
    days++;
    let [start,end]=intervals[0];
    for(const [a,b] of intervals.slice(1)){
      if(a<=end){end=Math.max(end,b);continue;}
      classMinutes+=end-start;gapMinutes+=a-end;start=a;end=b;
    }
    classMinutes+=end-start;
  }
  return {days,gapMinutes,classMinutes};
}
export function normalizeStudioConstraints(input:StudioConstraints):StudioConstraints{
  return {required:getSelectedCourses(input.required).map(c=>c.id),unavailableDays:DEMO_DAYS.filter(day=>input.unavailableDays.includes(day))};
}
/** Bounded enumeration on synthetic fixtures. A lock is a hard constraint, never a preference. */
export function solveStudioConstraints(selected:readonly string[],targetValue:unknown,preference:DemoPlanPreference|'gaps',input:StudioConstraints):StudioResult{
  const target=normalizePlanTarget(targetValue),constraints=normalizeStudioConstraints(input);
  const required=new Set(constraints.required),blocked=new Set(constraints.unavailableDays);
  const current=new Set(getSelectedCourses(selected).map(c=>c.id));
  const issues:StudioIssue[]=[];
  if(getDemoTimeConflicts(constraints.required).length)issues.push('required-conflict');
  if(getDemoTotalUnits(constraints.required)>target)issues.push('required-over-target');
  if(getSelectedCourses(constraints.required).some(c=>blocked.has(c.day)))issues.push('required-unavailable');
  if(issues.length)return {options:[],issues,examined:0,feasible:0};
  const pool=DEMO_COURSES.filter(c=>!blocked.has(c.day));
  if(!pool.length||pool.length>12)return {options:[],issues:['no-courses'],examined:0,feasible:0};
  let examined=0;
  const options:StudioOption[]=[];
  for(let mask=1;mask<(1<<pool.length);mask++){
    examined++;
    const ids=pool.filter((_,i)=>Boolean(mask&(1<<i))).map(c=>c.id);
    if(![...required].every(id=>ids.includes(id)))continue;
    const units=getDemoTotalUnits(ids);
    if(units>target||getDemoTimeConflicts(ids).length)continue;
    const added=ids.filter(id=>!current.has(id)),removed=[...current].filter(id=>!ids.includes(id));
    options.push({ids,units,...measureStudioWeek(ids),retained:ids.length-added.length,added,removed});
  }
  options.sort((a,b)=>b.units-a.units||
    (preference==='compact'?a.days-b.days||b.retained-a.retained||a.gapMinutes-b.gapMinutes:
      preference==='gaps'?a.gapMinutes-b.gapMinutes||b.retained-a.retained||a.days-b.days:
      b.retained-a.retained||a.days-b.days||a.gapMinutes-b.gapMinutes)||
    (a.ids.join(',')<b.ids.join(',')?-1:a.ids.join(',')>b.ids.join(',')?1:0));
  return {options:options.slice(0,3),issues:options.length?[]:['no-courses'],examined,feasible:options.length};
}
export function studioConstraintViolations(ids:readonly string[],input:StudioConstraints){
  const constraints=normalizeStudioConstraints(input),courses=getSelectedCourses(ids);
  const chosen=new Set(courses.map(c=>c.id));
  return {missing:constraints.required.filter(id=>!chosen.has(id)),unavailable:courses.filter(c=>constraints.unavailableDays.includes(c.day)).map(c=>c.id)};
}
