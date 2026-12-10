import type {DemandSurvey} from '../types';
import {reportableDemandResponses,type DemandReportResponse} from './demand-report-scope';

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
export function aggregateDemand(surveys:readonly DemandSurvey[],responses:readonly DemandReportResponse[]){
  const latest=new Map<string,Map<string,DemandReportResponse>>();
  for(const s of surveys)for(const r of reportableDemandResponses(s,responses)){
    if(!r.userId)continue;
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

const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

/** Validate the report against the exact selection before showing or exporting it. */
export function validAggregateReport(value:unknown,ids:readonly string[],courseIds:readonly string[]):value is DemandAggregate{
  if(!value||typeof value!=='object')return false;
  const r=value as DemandAggregate;
  if(!Array.isArray(r.surveyIds)||r.surveyIds.length!==ids.length||
    !ids.every((id,i)=>r.surveyIds[i]===id)||!Array.isArray(r.forms)||r.forms.length!==ids.length||
    !Array.isArray(r.byCourse)||!Array.isArray(r.cohorts))return false;
  if(!nonnegative(r.participantCount)||!nonnegative(r.submittedResponseCount)||
    !nonnegative(r.withRequests)||!nonnegative(r.withoutRequests)||
    r.withRequests+r.withoutRequests!==r.participantCount||r.submittedResponseCount<r.participantCount)return false;
  if(!ids.every((id,i)=>r.forms[i]?.surveyId===id&&nonnegative(r.forms[i].participantCount)&&
    r.forms[i].participantCount<=r.participantCount)||
    r.forms.reduce((total,row)=>total+row.participantCount,0)!==r.submittedResponseCount)return false;

  const expected=new Set(courseIds);
  const overall=new Map<string,number>();
  if(r.byCourse.length!==expected.size||!r.byCourse.every(row=>{
    if(!row||!expected.has(row.courseId)||overall.has(row.courseId)||!nonnegative(row.count)||row.count>r.withRequests)return false;
    overall.set(row.courseId,row.count);
    return true;
  }))return false;

  const groupIds=new Set<string|null>();
  const byGroup=new Map<string,number>();
  let total=0;
  let minRequesters=0,maxRequesters=0;
  for(const group of r.cohorts){
    if(!group||(group.entryYearId!==null&&(typeof group.entryYearId!=='string'||!group.entryYearId))||
      groupIds.has(group.entryYearId)||!nonnegative(group.participantCount)||group.participantCount===0||
      !Array.isArray(group.byCourse))return false;
    groupIds.add(group.entryYearId);
    total+=group.participantCount;
    const courseSeen=new Set<string>();
    let minInGroup=0,maxInGroup=0;
    for(const row of group.byCourse){
      if(!row||!overall.has(row.courseId)||courseSeen.has(row.courseId)||
        !nonnegative(row.count)||row.count<=0||row.count>group.participantCount)return false;
      courseSeen.add(row.courseId);
      byGroup.set(row.courseId,(byGroup.get(row.courseId)||0)+row.count);
      minInGroup=Math.max(minInGroup,row.count);
      maxInGroup+=Math.min(row.count,group.participantCount-maxInGroup);
    }
    // Cohorts partition participants. Inside one cohort the overlap between
    // courses is unknown: the largest course sets the lower bound, and
    // the sum of course counts capped by the cohort size is the upper bound.
    minRequesters+=minInGroup;
    maxRequesters+=maxInGroup;
  }
  return total===r.participantCount&&r.withRequests>=minRequesters&&r.withRequests<=maxRequesters&&
    [...overall].every(([id,count])=>(byGroup.get(id)||0)===count);
}
