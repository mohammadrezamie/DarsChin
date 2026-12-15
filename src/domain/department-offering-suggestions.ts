import {departmentCourses,reviewDepartmentDraft,mergedTeachingAvailability,type DepartmentScope,type DepartmentCourse,type TeachingResource,type DraftSection,type TeachingWindow} from './department-offering-planner';
import {CLASS_WEEKDAYS,normalizedClassDay} from './plan-conflicts';
import {confirmedDepartmentSlots,type DepartmentSlotRule} from './department-slot-rules';

export type SectionTemplate = {courseId:string;capacity:number;fixedSlotRule?:{rule:DepartmentSlotRule;days:readonly string[]}} & ({sessionMinutes:number;sessionDurations?:never;distinctDays?:never}|{sessionDurations:readonly number[];distinctDays:boolean;sessionMinutes?:never});
export type DepartmentSuggestionStrategy = 'earliest'|'latest';
const durations=(t:SectionTemplate):readonly number[]=>t.sessionDurations??[t.sessionMinutes];
export type SuggestionReason = 'unknown-demand'|'unknown-capacity'|'missing-template'|'no-slot-found'|'search-limit'|'draft-invalid'|'unverified-slot-rule';
const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');

/** Bounded, deterministic, additive heuristic, not an optimal solver.
 * Explicit single or multiple session templates; no inferred credit/contact conversion or room capacity.
 * Never mutate or replace existing sections. The scope loader remains a server responsibility. */
export function suggestDepartmentSections(input:{
 scope:DepartmentScope;courses:readonly DepartmentCourse[];resources:readonly TeachingResource[];
 sections:readonly DraftSection[];templates:readonly SectionTemplate[];maxAdded?:number;strategy?:DepartmentSuggestionStrategy;
}){
 const {scope,courses,resources,sections,templates}=input;
 const initial=reviewDepartmentDraft(scope,courses,resources,sections);
 const additions:DraftSection[]=[];
 const reasons:{courseId:string;reason:SuggestionReason}[]=[];
 const validTemplate=(t:SectionTemplate)=>Number.isSafeInteger(t.capacity)&&t.capacity>0&&durations(t).length>=1&&durations(t).length<=5&&durations(t).every(n=>Number.isSafeInteger(n)&&n>=1&&n<=720)&&(!t.sessionDurations||typeof t.distinctDays==='boolean');
 const maxAdded=typeof input.maxAdded==='number'&&Number.isSafeInteger(input.maxAdded)?Math.max(0,Math.min(20,input.maxAdded)):8;
 const maxTrials=1000;
 let trials=0,limited=false;
 const working=[...sections];
 const ids=new Set(sections.map(s=>s.id));
 let serial=1;
 const nextId=()=>{while(ids.has('proposal-'+serial))serial++;return 'proposal-'+serial;};
 const owned=departmentCourses(scope,courses);
 if(!initial.valid)return {additions,reasons:owned.map(c=>({courseId:c.id,reason:'draft-invalid' as const})),limited,review:initial,trials};
 // Largest verified unmet seat count first; stable course ID tie-break.
 const targets=[...initial.coverage].sort((a,b)=>(b.unmet??-1)-(a.unmet??-1)||a.courseId.localeCompare(b.courseId));
 for(const target of targets){
  if(target.demand===null&&target.requiredSections===null){reasons.push({courseId:target.courseId,reason:'unknown-demand'});continue;}
  if(target.capacity===null){reasons.push({courseId:target.courseId,reason:'unknown-capacity'});continue;}
  let unmet=target.unmet??0,remaining=target.remainingSections??0;
  if(!unmet&&!remaining)continue;
  const matches=templates.filter(t=>t.courseId===target.courseId&&validTemplate(t));
  if(matches.length!==1){reasons.push({courseId:target.courseId,reason:'missing-template'});continue;}
  const template=matches[0];
  const fixed=template.fixedSlotRule;
  const fixedSlots=fixed?confirmedDepartmentSlots(fixed.rule):null;
  // Fixed-rule mode never falls back to arbitrary starts. Explicit one-session
  // scope: practical/combined and multi-session rules need separate approval.
  const fixedDays=fixed?fixed.days.map(normalizedClassDay):[];
  if(fixed&&(!fixedSlots?.length||!fixedDays.length||fixedDays.some(d=>!d)||new Set(fixedDays).size!==fixedDays.length||durations(template).length!==1||fixedSlots.some(slot=>slot.instructionMinutes!==durations(template)[0]))){reasons.push({courseId:target.courseId,reason:'unverified-slot-rule'});continue;}
  while(unmet>0||remaining>0){
   if(additions.length>=maxAdded||trials>=maxTrials){limited=true;reasons.push({courseId:target.courseId,reason:'search-limit'});break;}
   let chosen:DraftSection|undefined;
   const review=reviewDepartmentDraft(scope,courses,resources,working);
   const workload=new Map(review.workloads.map(w=>[w.resourceId,w.total??Number.MAX_SAFE_INTEGER]));
   const eligible=resources.filter(r=>r.mayLead&&r.eligibleCourseIds.includes(target.courseId))
     .sort((a,b)=>(workload.get(a.id)??0)-(workload.get(b.id)??0)||a.id.localeCompare(b.id));
   const sessionDurations=durations(template);
   const id=nextId();
   // Check partial sessions against the entire draft, not merely one another.
   // No partial section can enter the returned proposal.
   for(const teacher of eligible){
    const windows=mergedTeachingAvailability(teacher.availability)
      .sort((a,b)=>CLASS_WEEKDAYS.indexOf(a.day)-CLASS_WEEKDAYS.indexOf(b.day)||a.start-b.start);
    if(input.strategy==='latest')windows.reverse();
    function place(sessions:TeachingWindow[]):DraftSection|undefined{
     if(sessions.length===sessionDurations.length)return {id,courseId:target.courseId,instructorId:teacher.id,capacity:template.capacity,sessions};
     const duration=sessionDurations[sessions.length];
     for(const window of windows){
      if(template.distinctDays&&sessions.some(s=>s.day===window.day))continue;
      if(fixed&&!fixedDays.includes(window.day))continue;
      const times:{start:number;end:number}[]=[];
      if(fixedSlots){for(const slot of fixedSlots)if(slot.start>=window.start&&slot.end<=window.end)times.push({start:slot.start,end:slot.end});}
      else for(let start=window.start;start+duration<=window.end;start+=30)times.push({start,end:start+duration});
      if(input.strategy==='latest')times.reverse();
      for(const {start,end} of times){
       if(trials>=maxTrials)return undefined;
       trials++;
       const next=[...sessions,{day:window.day,start:clock(start),end:clock(end)}];
       const candidate:DraftSection={id,courseId:target.courseId,instructorId:teacher.id,capacity:template.capacity,sessions:next};
       if(!reviewDepartmentDraft(scope,courses,resources,[...working,candidate]).valid)continue;
       const complete=place(next);
       if(complete)return complete;
      }
     }
     return undefined;
    }
    chosen=place([]);
    if(chosen||trials>=maxTrials)break;
   }
   if(!chosen){
    if(trials>=maxTrials)limited=true;
    reasons.push({courseId:target.courseId,reason:trials>=maxTrials?'search-limit':'no-slot-found'});break;
   }
   ids.add(chosen.id);working.push(chosen);additions.push(chosen);unmet-=template.capacity;remaining--;
  }
 }
 return {additions,reasons,limited,review:reviewDepartmentDraft(scope,courses,resources,working),trials};
}

/** Two deterministic search orders, each independently validated and bounded. */
export function compareDepartmentProposals(input:Parameters<typeof suggestDepartmentSections>[0]){
 return (['earliest','latest'] as const).map(strategy=>({strategy,result:suggestDepartmentSections({...input,strategy})}));
}
