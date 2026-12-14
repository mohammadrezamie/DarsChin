import {clockMinutes,normalizedClassDay,CLASS_WEEKDAYS} from './plan-conflicts';

export type DepartmentScope = {universityId:string;campusId:string;degreeLevelId:string;majorId:string;termId:string};
export type TeachingWindow = {day:string;start:string;end:string};
export type DepartmentCourse = {id:string;name:string;ownerMajorId:string;degreeLevelId:string;kind:'department'|'general'|'external';credits:number;demand:number|null;requiredSections?:number|null};
export type TeachingResource = {id:string;name:string;role:'faculty'|'visiting'|'assistant'|'unknown';affiliation?:'home'|'external';externalDepartment?:string;eligibleCourseIds:readonly string[];mayLead:boolean;maxWeeklyMinutes:number|null;availability:readonly TeachingWindow[];commitments:readonly TeachingWindow[]};
export type DraftSection = {id:string;courseId:string;instructorId:string;capacity:number|null;sessions:readonly TeachingWindow[]};
export type PlanIssueCode = 'duplicate-section'|'course-outside-scope'|'unknown-instructor'|'instructor-not-authorized'|'capacity-invalid'|'missing-session'|'invalid-time'|'outside-availability'|'instructor-overlap'|'workload-unknown'|'workload-exceeded'|'resource-data-invalid';
export type PlanIssue = {code:PlanIssueCode;sectionId:string;relatedSectionId?:string};
const sameScope = (course:DepartmentCourse,scope:DepartmentScope)=>course.kind==='department'&&course.ownerMajorId===scope.majorId&&course.degreeLevelId===scope.degreeLevelId;
export function departmentCourses(scope:DepartmentScope,courses:readonly DepartmentCourse[]) {
  return courses.filter(course=>sameScope(course,scope));
}
export function parseTeachingWindow(window:TeachingWindow) {
  const day=normalizedClassDay(window.day), start=clockMinutes(window.start), end=clockMinutes(window.end);
  return day&&start!==null&&end!==null&&end>start?{day,start,end}:null;
}
type Parsed = NonNullable<ReturnType<typeof parseTeachingWindow>>;
const overlaps=(a:Parsed,b:Parsed)=>a.day===b.day&&a.start<b.end&&b.start<a.end;
/** Combine confirmed adjacent or overlapping windows without bridging a gap. */
export function mergedTeachingAvailability(windows:readonly TeachingWindow[]):Parsed[]{
 const parsed=windows.map(parseTeachingWindow);
 if(parsed.some(w=>w===null))return [];
 const ordered=(parsed as Parsed[]).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.end-b.end);
 const merged:Parsed[]=[];
 for(const window of ordered){const last=merged[merged.length-1];if(last&&last.day===window.day&&window.start<=last.end)last.end=Math.max(last.end,window.end);else merged.push({...window});}
 return merged;
}
const includes=(a:Parsed,b:Parsed)=>a.day===b.day&&a.start<=b.start&&a.end>=b.end;
const count=(n:number|null)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

/** Validate a single department draft against teaching resources, never student conflicts.
 * Inputs must be supplied by an authorized scope loader in production; this is not an authorization check. */
export function reviewDepartmentDraft(scope:DepartmentScope,courses:readonly DepartmentCourse[],resources:readonly TeachingResource[],sections:readonly DraftSection[]) {
  const owned=departmentCourses(scope,courses);
  const issues:PlanIssue[]=[];
  const add=(code:PlanIssueCode,sectionId:string,relatedSectionId?:string)=>issues.push({code,sectionId,...(relatedSectionId?{relatedSectionId}:{})});
  const assignments=new Map<string,{sectionId:string;window:Parsed}[]>();
  const byResource=new Map(resources.map(resource=>[resource.id,resource]));
  const sectionCounts=new Map<string,number>();
  for(const section of sections)sectionCounts.set(section.id,(sectionCounts.get(section.id)??0)+1);
  for(const section of sections){
    if(sectionCounts.get(section.id)!>1)add('duplicate-section',section.id);
    const matches=owned.filter(course=>course.id===section.courseId);
    if(matches.length!==1)add('course-outside-scope',section.id);
    if(section.capacity!==null&&(!count(section.capacity)||section.capacity===0))add('capacity-invalid',section.id);
    const resource=byResource.get(section.instructorId);
    if(!resource||resources.filter(item=>item.id===section.instructorId).length!==1){add('unknown-instructor',section.id);continue;}
    if(!resource.mayLead||!resource.eligibleCourseIds.includes(section.courseId))add('instructor-not-authorized',section.id);
    const available=mergedTeachingAvailability(resource.availability);
    const commitments=resource.commitments.map(parseTeachingWindow);
    if(resource.availability.some(w=>parseTeachingWindow(w)===null)||commitments.some(x=>x===null)||(resource.affiliation==='external'&&!resource.externalDepartment?.trim()))add('resource-data-invalid',section.id);
    if(!section.sessions.length)add('missing-session',section.id);
    for(const session of section.sessions){
      const parsed=parseTeachingWindow(session);
      if(!parsed){add('invalid-time',section.id);continue;}
      if(!available.some(window=>window&&includes(window,parsed)))add('outside-availability',section.id);
      if(commitments.some(window=>window&&overlaps(window,parsed)))add('instructor-overlap',section.id);
      const list=assignments.get(resource.id)??[];
      for(const previous of list)if(overlaps(previous.window,parsed)){
        add('instructor-overlap',section.id,previous.sectionId);
        if(previous.sectionId!==section.id)add('instructor-overlap',previous.sectionId,section.id);
      }
      list.push({sectionId:section.id,window:parsed});
      assignments.set(resource.id,list);
    }
  }
  const workloads=resources.map(resource=>{
    const assigned=assignments.get(resource.id)??[];
    const existing=resource.commitments.map(parseTeachingWindow);
    const committed=existing.every(x=>x!==null)?existing.reduce((n,x)=>n+(x!.end-x!.start),0):null;
    const planned=assigned.reduce((n,x)=>n+x.window.end-x.window.start,0);
    const limit=count(resource.maxWeeklyMinutes)?resource.maxWeeklyMinutes:null;
    const total=committed===null?null:planned+committed;
    for(const id of new Set(assigned.map(x=>x.sectionId))){
      if(limit===null||total===null)add('workload-unknown',id);
      else if(total>limit)add('workload-exceeded',id);
    }
    return {resourceId:resource.id,planned,committed,total,limit};
  });
  const invalid=new Set(issues.map(issue=>issue.sectionId));
  const coverage=owned.map(course=>{
    const planned=sections.filter(section=>section.courseId===course.id);
    const valid=planned.filter(section=>!invalid.has(section.id));
    const capacity=planned.every(section=>!invalid.has(section.id)&&count(section.capacity))?valid.reduce((n,section)=>n+section.capacity!,0):null;
    const demand=count(course.demand)?course.demand:null;
    const requiredSections=count(course.requiredSections??null)?course.requiredSections!:null;
    const validSectionCount=valid.length;
    return {courseId:course.id,demand,capacity,unmet:demand===null||capacity===null?null:Math.max(0,demand-capacity),sectionCount:planned.length,validSectionCount,requiredSections,remainingSections:requiredSections===null?null:Math.max(0,requiredSections-validSectionCount),excessSections:requiredSections===null?null:Math.max(0,validSectionCount-requiredSections)};
  });
  const timetable=CLASS_WEEKDAYS.map(day=>({day,sessions:sections.flatMap(section=>section.sessions.flatMap((session,index)=>{
    const parsed=parseTeachingWindow(session);
    return parsed?.day===day?[{sectionId:section.id,courseId:section.courseId,instructorId:section.instructorId,index,start:parsed.start,end:parsed.end,valid:!invalid.has(section.id)}]:[];
  })).sort((a,b)=>a.start-b.start||a.end-b.end||a.sectionId.localeCompare(b.sectionId))}));
  // Resource validity is not submission readiness: an empty or capacity-
  // incomplete draft can be edited but cannot be sent for review.
  const unconfirmedCapacityCount=sections.filter(section=>!count(section.capacity)||section.capacity===0).length;
  const valid=issues.length===0;
  const readyForReview=valid&&sections.length>0&&unconfirmedCapacityCount===0;
  return {issues,workloads,coverage,timetable,valid,unconfirmedCapacityCount,readyForReview};
}
