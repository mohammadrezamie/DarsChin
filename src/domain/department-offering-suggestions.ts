import {departmentCourses,reviewDepartmentDraft,parseTeachingWindow,type DepartmentScope,type DepartmentCourse,type TeachingResource,type DraftSection} from './department-offering-planner';
import {CLASS_WEEKDAYS} from './plan-conflicts';

export type SectionTemplate = {courseId:string;capacity:number;sessionMinutes:number};
export type SuggestionReason = 'unknown-demand'|'unknown-capacity'|'missing-template'|'no-slot-found'|'search-limit'|'draft-invalid';
const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');

/** Bounded, deterministic, additive heuristic, not an optimal solver.
 * One-session templates only; no inferred credit/contact conversion or room capacity.
 * Never mutate or replace existing sections. The scope loader remains a server responsibility. */
export function suggestDepartmentSections(input:{
 scope:DepartmentScope;courses:readonly DepartmentCourse[];resources:readonly TeachingResource[];
 sections:readonly DraftSection[];templates:readonly SectionTemplate[];maxAdded?:number;
}){
 const {scope,courses,resources,sections,templates}=input;
 const initial=reviewDepartmentDraft(scope,courses,resources,sections);
 const additions:DraftSection[]=[];
 const reasons:{courseId:string;reason:SuggestionReason}[]=[];
 const validTemplate=(t:SectionTemplate)=>Number.isSafeInteger(t.capacity)&&t.capacity>0&&Number.isSafeInteger(t.sessionMinutes)&&t.sessionMinutes>=1&&t.sessionMinutes<=720;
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
  if(target.demand===null){reasons.push({courseId:target.courseId,reason:'unknown-demand'});continue;}
  if(target.capacity===null){reasons.push({courseId:target.courseId,reason:'unknown-capacity'});continue;}
  let unmet=target.unmet??0;
  if(!unmet)continue;
  const matches=templates.filter(t=>t.courseId===target.courseId&&validTemplate(t));
  if(matches.length!==1){reasons.push({courseId:target.courseId,reason:'missing-template'});continue;}
  const template=matches[0];
  while(unmet>0){
   if(additions.length>=maxAdded||trials>=maxTrials){limited=true;reasons.push({courseId:target.courseId,reason:'search-limit'});break;}
   let chosen:DraftSection|undefined;
   const review=reviewDepartmentDraft(scope,courses,resources,working);
   const workload=new Map(review.workloads.map(w=>[w.resourceId,w.total??Number.MAX_SAFE_INTEGER]));
   const eligible=resources.filter(r=>r.mayLead&&r.eligibleCourseIds.includes(target.courseId))
     .sort((a,b)=>(workload.get(a.id)??0)-(workload.get(b.id)??0)||a.id.localeCompare(b.id));
   search:for(const teacher of eligible){
    const windows=teacher.availability.map(parseTeachingWindow).filter((w):w is NonNullable<typeof w>=>w!==null)
      .sort((a,b)=>CLASS_WEEKDAYS.indexOf(a.day)-CLASS_WEEKDAYS.indexOf(b.day)||a.start-b.start);
    for(const window of windows){
     // Use actual window start, then 30-minute increments; bounded search is not proof of infeasibility.
     for(let start=window.start;start+template.sessionMinutes<=window.end;start+=30){
      if(trials>=maxTrials)break search;
      trials++;
      const candidate:DraftSection={id:nextId(),courseId:target.courseId,instructorId:teacher.id,capacity:template.capacity,
        sessions:[{day:window.day,start:clock(start),end:clock(start+template.sessionMinutes)}]};
      if(reviewDepartmentDraft(scope,courses,resources,[...working,candidate]).valid){chosen=candidate;break search;}
     }
    }
   }
   if(!chosen){
    if(trials>=maxTrials)limited=true;
    reasons.push({courseId:target.courseId,reason:trials>=maxTrials?'search-limit':'no-slot-found'});break;
   }
   ids.add(chosen.id);working.push(chosen);additions.push(chosen);unmet-=template.capacity;
  }
 }
 return {additions,reasons,limited,review:reviewDepartmentDraft(scope,courses,resources,working),trials};
}
