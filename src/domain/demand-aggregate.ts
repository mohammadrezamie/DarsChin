import type {DemandSurvey,DemandResponse} from '../types';

export const DEMAND_AGGREGATE_MAX=20;
export function sameDemandTermScope(a:DemandSurvey,b:DemandSurvey){
  return a.targetTermId===b.targetTermId&&a.universityId===b.universityId&&a.campusId===b.campusId&&
    a.degreeLevelId===b.degreeLevelId&&a.majorId===b.majorId;
}
export function aggregateCandidates(anchor:DemandSurvey,surveys:readonly DemandSurvey[]){
  return anchor.status==='DRAFT'?[]:surveys.filter(s=>s.id!==anchor.id&&s.status!=='DRAFT'&&sameDemandTermScope(anchor,s));
}
export function validAggregateSelection(anchor:DemandSurvey,surveys:readonly DemandSurvey[],ids:readonly string[]){
  if(ids.length<2||ids.length>DEMAND_AGGREGATE_MAX||new Set(ids).size!==ids.length||!ids.includes(anchor.id))return null;
  const selected:DemandSurvey[]=[];
  for(const id of ids){
    const matches=surveys.filter(s=>s.id===id);
    if(matches.length!==1||matches[0].status==='DRAFT'||!sameDemandTermScope(anchor,matches[0]))return null;
    selected.push(matches[0]);
  }
  return selected;
}

/** Unique accounts, not student-entered numbers. Each form keeps only its latest
 * effective response; requested courses are the union across selected forms.
 * A person whose historical cohort differs across forms is not reassigned. */
export function aggregateDemand(surveys:readonly DemandSurvey[],responses:readonly DemandResponse[]){
  const bySurvey=new Map(surveys.map(s=>[s.id,s]));
  const latest=new Map<string,Map<string,DemandResponse>>();
  for(const r of responses){
    const s=bySurvey.get(r.surveyId);
    if(!s||!r.userId||r.snapshot.campusId!==s.campusId||r.snapshot.majorId!==s.majorId||
      (s.entryYearIds.length&&!s.entryYearIds.includes(r.snapshot.entryYearId))||
      (s.trackIds.length&&(!r.snapshot.isTrackSelected||!r.snapshot.selectedTrackId||!s.trackIds.includes(r.snapshot.selectedTrackId))))continue;
    let users=latest.get(s.id);if(!users){users=new Map();latest.set(s.id,users);}
    const old=users.get(r.userId);
    const time=Date.parse(r.updatedAt),oldTime=old?Date.parse(old.updatedAt):NaN;
    if(!Number.isFinite(time))continue;
    if(!old||time>oldTime||(time===oldTime&&r.id>old.id))users.set(r.userId,r);
  }
  const people=new Map<string,{cohorts:Set<string>;courses:Set<string>}>();
  const forms=surveys.map(s=>{
    const allowed=new Set(s.courseIds);
    const rows=[...(latest.get(s.id)?.values()||[])];
    for(const r of rows){
      let person=people.get(r.userId);
      if(!person){person={cohorts:new Set(),courses:new Set()};people.set(r.userId,person);}
      person.cohorts.add(r.snapshot.entryYearId);
      for(const id of r.courseIds)if(allowed.has(id))person.courses.add(id);
    }
    return {surveyId:s.id,participantCount:rows.length};
  });
  const courses=[...new Set(surveys.flatMap(s=>s.courseIds))].sort();
  const counts=new Map(courses.map(id=>[id,0]));
  const cohorts=new Map<string|null,{participantCount:number;courseCounts:Map<string,number>}>();
  let withRequests=0;
  for(const person of people.values()){
    const ids=[...person.cohorts];
    const cohort=ids.length===1&&ids[0]?ids[0]:null;
    let group=cohorts.get(cohort);
    if(!group){group={participantCount:0,courseCounts:new Map()};cohorts.set(cohort,group);}
    group.participantCount++;
    if(person.courses.size)withRequests++;
    for(const id of person.courses){
      counts.set(id,(counts.get(id)||0)+1);
      group.courseCounts.set(id,(group.courseCounts.get(id)||0)+1);
    }
  }
  return {surveyIds:surveys.map(s=>s.id),participantCount:people.size,
    submittedResponseCount:forms.reduce((n,f)=>n+f.participantCount,0),
    withRequests,withoutRequests:people.size-withRequests,forms,
    cohorts:[...cohorts].map(([entryYearId,g])=>({entryYearId,participantCount:g.participantCount,
      byCourse:[...g.courseCounts].map(([courseId,count])=>({courseId,count})).sort((a,b)=>a.courseId.localeCompare(b.courseId))}))
      .sort((a,b)=>String(a.entryYearId??'').localeCompare(String(b.entryYearId??''))),
    byCourse:[...counts].map(([courseId,count])=>({courseId,count})).sort((a,b)=>b.count-a.count||a.courseId.localeCompare(b.courseId))};
}
export type DemandAggregate=ReturnType<typeof aggregateDemand>;
