import {RATING_DIMENSIONS,validRatingScores,type RatingScores,type RatingDimension} from './teacher-ratings';
import type {DepartmentScope} from './department-offering-planner';
import {matchesDepartmentScope} from './department-draft-workflow';

export type TeachingRole='faculty'|'visiting'|'assistant';
export type EvaluationAssignment={id:string;sectionId:string;courseId:string;teacherId:string;role:TeachingRole;scope:DepartmentScope};
export type ParticipationEvidence={studentId:string;assignmentId:string;state:'verified-attendance'|'verified-completion'|'unverified';source:'authoritative'|'self-reported'};
export type EvaluationCampaign={id:string;scope:DepartmentScope;assignmentIds:readonly string[];opensAt:number;closesAt:number;status:'draft'|'open'|'closed'|'published'};
export type EvaluationGrant={scope:DepartmentScope;actions:readonly ('open'|'close'|'publish')[];expiresAt:number;revoked:boolean};
export type EvaluationManager={id:string;grants:readonly EvaluationGrant[]};
export type VerifiedRating={campaignId:string;studentId:string;assignmentId:string;scores:RatingScores;updatedAt:number};
export type PublishedTeacherQuality={campaignId:string;termId:string;courseId:string;teacherId:string;role:TeachingRole;sampleSize:number|null;average:number|null;scores:Record<RatingDimension,number>|null};
export const MIN_VERIFIED_PUBLICATION_SAMPLE=5;
const roles:readonly TeachingRole[]=['faculty','visiting','assistant'];
const nonempty=(x:string)=>typeof x==='string'&&x.trim().length>0;
const validWindow=(c:EvaluationCampaign)=>Number.isSafeInteger(c.opensAt)&&Number.isSafeInteger(c.closesAt)&&c.opensAt<c.closesAt;
const uniqueIds=(ids:readonly string[])=>ids.length>0&&ids.every(nonempty)&&new Set(ids).size===ids.length;
export function isEvaluationAccepting(c:EvaluationCampaign,now:number):boolean{
 return c.status==='open'&&validWindow(c)&&Number.isSafeInteger(now)&&now>=c.opensAt&&now<c.closesAt;
}
function scopedAssignments(c:EvaluationCampaign,assignments:readonly EvaluationAssignment[]):EvaluationAssignment[]|null{
 if(!uniqueIds(c.assignmentIds)||!nonempty(c.id)||!matchesDepartmentScope(c.scope,c.scope))return null;
 const result:EvaluationAssignment[]=[];
 for(const id of c.assignmentIds){
  const found=assignments.filter(a=>a.id===id);
  if(found.length!==1)return null;
  const a=found[0];
  if(!matchesDepartmentScope(a.scope,c.scope)||!nonempty(a.sectionId)||!nonempty(a.courseId)||!nonempty(a.teacherId)||!roles.includes(a.role))return null;
  result.push(a);
 }
 // An assignment identifies a teacher/role in a specific taught section, not a display name.
 const keys=result.map(a=>JSON.stringify([a.sectionId,a.courseId,a.teacherId,a.role]));
 return new Set(keys).size===keys.length?result:null;
}
export function managerMayEvaluate(actor:EvaluationManager,c:EvaluationCampaign,action:'open'|'close'|'publish',now:number):boolean{
 return nonempty(actor.id)&&Number.isSafeInteger(now)&&actor.grants.some(g=>g.revoked===false&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>now&&matchesDepartmentScope(g.scope,c.scope)&&g.actions.includes(action));
}
/** Prototype over trusted typed inputs. No request-body actor, real API or permission grant. */
export function changeEvaluationCollection(c:EvaluationCampaign,actor:EvaluationManager,action:'open'|'close',assignments:readonly EvaluationAssignment[],now:number):EvaluationCampaign|null{
 if(!managerMayEvaluate(actor,c,action,now)||!validWindow(c)||!scopedAssignments(c,assignments))return null;
 if(action==='open'&&c.status==='draft'&&now<c.closesAt)return {...c,status:'open'};
 if(action==='close'&&c.status==='open')return {...c,status:'closed'};
 return null;
}
export function eligibleEvaluationAssignments(c:EvaluationCampaign,studentId:string,assignments:readonly EvaluationAssignment[],evidence:readonly ParticipationEvidence[],now:number):EvaluationAssignment[]{
 if(!nonempty(studentId)||!isEvaluationAccepting(c,now))return [];
 return (scopedAssignments(c,assignments)??[]).filter(a=>{
  const records=evidence.filter(e=>e.studentId===studentId&&e.assignmentId===a.id);
  return records.length===1&&records[0].source==='authoritative'&&(records[0].state==='verified-attendance'||records[0].state==='verified-completion');
 });
}
export type RatingWriteResult={ok:true;ratings:VerifiedRating[]}|{ok:false;reason:'invalid-stars'|'not-eligible'};
/** studentId must come from authenticated server identity. Never infer attendance from a plan or course-only history. */
export function recordVerifiedRating(c:EvaluationCampaign,studentId:string,assignmentId:string,scores:unknown,assignments:readonly EvaluationAssignment[],evidence:readonly ParticipationEvidence[],ratings:readonly VerifiedRating[],now:number):RatingWriteResult{
 if(!validRatingScores(scores))return {ok:false,reason:'invalid-stars'};
 if(!eligibleEvaluationAssignments(c,studentId,assignments,evidence,now).some(a=>a.id===assignmentId))return {ok:false,reason:'not-eligible'};
 // A stale local snapshot must never overwrite a later accepted contribution.
 if(ratings.some(r=>r.campaignId===c.id&&r.studentId===studentId&&r.assignmentId===assignmentId&&r.updatedAt>now))return {ok:false,reason:'not-eligible'};
 return {ok:true,ratings:[...ratings.filter(r=>!(r.campaignId===c.id&&r.studentId===studentId&&r.assignmentId===assignmentId)),{campaignId:c.id,studentId,assignmentId,scores:{...scores},updatedAt:now}]};
}
/** Produce one fixed, privacy-filtered course/teacher/role cohort snapshot.
 * Storage must enforce one publication per campaign, prevent overlapping releases/differencing,
 * and authorize scope on read. No raw identities or small exact counts leave the projection. */
export function publishEvaluation(c:EvaluationCampaign,actor:EvaluationManager,assignments:readonly EvaluationAssignment[],ratings:readonly VerifiedRating[],now:number):{campaign:EvaluationCampaign;summaries:PublishedTeacherQuality[]}|null{
 if(c.status!=='closed'||!validWindow(c)||now<c.opensAt||!managerMayEvaluate(actor,c,'publish',now))return null;
 const allowed=scopedAssignments(c,assignments);
 if(!allowed)return null;
 const groups=new Map<string,{assignment:EvaluationAssignment;votes:Map<string,VerifiedRating>}>();
 for(const a of allowed){
  const key=JSON.stringify([a.courseId,a.teacherId,a.role]);
  const group=groups.get(key)??{assignment:a,votes:new Map<string,VerifiedRating>()};
  for(const r of ratings){
   if(r.campaignId!==c.id||r.assignmentId!==a.id||!nonempty(r.studentId)||!validRatingScores(r.scores)||!Number.isSafeInteger(r.updatedAt)||r.updatedAt<c.opensAt||r.updatedAt>=c.closesAt||r.updatedAt>now)continue;
   const previous=group.votes.get(r.studentId);
   if(!previous||r.updatedAt>previous.updatedAt||(r.updatedAt===previous.updatedAt&&r.assignmentId>previous.assignmentId))group.votes.set(r.studentId,r);
  }
  groups.set(key,group);
 }
 const summaries=[...groups.values()].map(({assignment:a,votes}):PublishedTeacherQuality=>{
  const base={campaignId:c.id,termId:c.scope.termId,courseId:a.courseId,teacherId:a.teacherId,role:a.role};
  const rows=[...votes.values()];
  if(rows.length<MIN_VERIFIED_PUBLICATION_SAMPLE)return {...base,sampleSize:null,average:null,scores:null};
  const score=(k:RatingDimension)=>rows.reduce((n,r)=>n+r.scores[k],0)/rows.length;
  const round=(n:number)=>Math.round(n*100)/100;
  const scores=Object.fromEntries(RATING_DIMENSIONS.map(k=>[k,round(score(k))])) as RatingScores;
  return {...base,sampleSize:rows.length,scores,average:round(RATING_DIMENSIONS.reduce((n,k)=>n+score(k),0)/RATING_DIMENSIONS.length)};
 });
 return {campaign:{...c,status:'published'},summaries};
}
