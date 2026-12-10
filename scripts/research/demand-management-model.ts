/** Isolated group management rehearsal. No HTTP registration or live connection. */
import {createHash,randomUUID} from 'node:crypto';
import type {AuditLog,DemandSurvey,User} from '../../src/types';
import type {MultiCohortDraft} from '../../src/domain/demand-multi-cohort';
import {managerCanAccessDemand} from '../../src/domain/course-demand';
import {buildDemandGroup,validateMultiCohortPlan,multiCohortGroupSummary,groupTransitionAllowed,surveyCatalogError,type DemandCatalogSource} from '../../server/utils/demand-management-policy.ts';
import {runPostgresTransaction,type PostgresTransaction,type PostgresTransactionPool} from '../../server/db/postgres-transaction.ts';
import {canonicalSnapshot} from './snapshot-bridge.ts';
import {qualified} from './domain-schema.ts';

export type ManagerActor=Readonly<{userId:string;sessionVersion:number}>;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.trim()===id&&id.length>0&&id.length<=120;
const validActor=(actor:ManagerActor)=>validId(actor.userId)&&Number.isSafeInteger(actor.sessionVersion)&&actor.sessionVersion>=0;
const tableMap={universities:'university',campuses:'campus',degreeLevels:'degree_level',majors:'major',academicTerms:'academic_term',curricula:'curriculum',entryYears:'entry_year',curriculumCourses:'curriculum_course',courses:'course',tracks:'track'} as const;
// Account lock is acquired first, as in the student write rehearsal. Coarse
// locks intentionally serialize context changes; no scalability claim.
const tables=['account','curriculum','entry_year','university','campus','degree_level','major','academic_term','curriculum_course','course','track','demand_draft','demand_survey','survey_course','audit_log'];
const lock=(tx:PostgresTransaction,write:boolean)=>tx.query('LOCK TABLE '+tables.map(qualified).join(',')+' IN '+(write?'SHARE ROW EXCLUSIVE':'SHARE')+' MODE');
async function account(tx:PostgresTransaction,actor:ManagerActor){
 const rows=(await tx.query("SELECT payload FROM "+qualified('account')+" WHERE id=$1 AND COALESCE(NULLIF(payload->'sessionVersion','null'::jsonb),'0'::jsonb)=to_jsonb($2::bigint) AND (NOT(payload ? 'deactivatedAt') OR payload->'deactivatedAt' IN ('null'::jsonb,'\"\"'::jsonb))",[actor.userId,actor.sessionVersion])).rows;
 const user=rows[0]?.payload as User|undefined;
 if(!user||!Array.isArray(user.roles)||!Array.isArray(user.permissions)||!Array.isArray(user.demandScopes)||user.roles.includes('super-admin')||!user.roles.includes('admin')||!user.permissions.includes('demand.manage'))return null;
 return user;
}
async function catalog(tx:PostgresTransaction):Promise<DemandCatalogSource>{
 const result:Record<string,unknown>={};
 for(const [name,table] of Object.entries(tableMap))
   result[name]=(await tx.query('SELECT payload FROM '+qualified(table)+' ORDER BY ordinal')).rows.map(row=>row.payload);
 return result as DemandCatalogSource;
}
async function groupRows(tx:PostgresTransaction,id:string){
 return (await tx.query("SELECT payload FROM "+qualified('demand_survey')+" WHERE payload->>'multiCohortGroupId'=$1 ORDER BY ordinal",[id])).rows.map(row=>row.payload as DemandSurvey);
}
const version=(id:string,rows:readonly DemandSurvey[])=>createHash('sha256').update(canonicalSnapshot([id,rows])).digest('hex');
const failure=(status:'denied'|'conflict'|'not-written'|'uncertain')=>({status});
async function append(tx:PostgresTransaction,table:string,payload:unknown){
 await tx.query('INSERT INTO '+qualified(table)+'(ordinal,payload) SELECT COALESCE(MAX(ordinal),-1)+1,$1::jsonb FROM '+qualified(table),[JSON.stringify(payload)]);
}
async function audit(tx:PostgresTransaction,actor:ManagerActor,action:string,entityId:string,stamp:string){
 const event:AuditLog={id:'audit-demand-'+randomUUID(),adminId:actor.userId,action,entityType:'DEMAND_SURVEY',entityId,createdAt:stamp};
 await append(tx,'audit_log',event);
}
export async function readGroup(pool:PostgresTransactionPool,input:ManagerActor,id:string){
 const actor={...input};
 if(!validActor(actor)||!validId(id))return failure('denied');
 const result=await runPostgresTransaction(pool,async tx=>{
  await lock(tx,false);const user=await account(tx,actor);
  if(!user)return failure('denied');
  const rows=await groupRows(tx,id),group=multiCohortGroupSummary(id,rows);
  if(!group||!rows.every(s=>managerCanAccessDemand(user,s)))return failure('denied');
  return {status:'ready',group,version:version(id,rows)} as const;
 });
 return result.status==='committed'?result.value:failure(result.status==='uncertain'?'uncertain':'not-written');
}
export async function createGroupFromDraft(pool:PostgresTransactionPool,input:ManagerActor,id:string,expectedRevision:number){
 const actor={...input};
 if(!validActor(actor)||!validId(id)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||expectedRevision>=Number.MAX_SAFE_INTEGER)return failure('denied');
 const result=await runPostgresTransaction(pool,async tx=>{
  await lock(tx,true);const user=await account(tx,actor);
  if(!user)return failure('denied');
  const matches=(await tx.query("SELECT ordinal,payload FROM "+qualified('demand_draft')+" WHERE payload->>'id'=$1",[id])).rows;
  if(matches.length!==1)return failure('denied');
  const draft=matches[0].payload as MultiCohortDraft;
  if(!managerCanAccessDemand(user,draft))return failure('denied');
  if(draft.createdSurveyGroupId||(draft.revision??1)!==expectedRevision)return failure('conflict');
  const source=await catalog(tx);
  if(!validateMultiCohortPlan(draft,source).ok)return failure('conflict');
  const stamp=new Date().toISOString();
  const {groupId,children,updatedDraft}=buildDemandGroup(draft,actor.userId,source,stamp);
  for(const survey of children){
   await append(tx,'demand_survey',survey);
   for(let i=0;i<survey.courseIds.length;i++)
    await tx.query('INSERT INTO '+qualified('survey_course')+'(ordinal,survey_id,position,course_id) SELECT COALESCE(MAX(ordinal),-1)+1,$1,$2,$3 FROM '+qualified('survey_course'),[survey.id,i,survey.courseIds[i]]);
  }
  const changed=await tx.query('UPDATE '+qualified('demand_draft')+' SET payload=$1::jsonb WHERE ordinal=$2',[JSON.stringify(updatedDraft),matches[0].ordinal]);
  if(changed.rowCount!==1)throw Error('Draft update mismatch');
  await audit(tx,actor,'DEMAND_MULTI_COHORT_GROUP_CREATED',groupId,stamp);
  return {status:'committed',group:multiCohortGroupSummary(groupId,children),revision:updatedDraft.revision,version:version(groupId,children)} as const;
 });
 return result.status==='committed'?result.value:failure(result.status==='uncertain'?'uncertain':'not-written');
}
export async function transitionGroup(pool:PostgresTransactionPool,input:ManagerActor,id:string,expectedVersion:string,next:DemandSurvey['status']){
 const actor={...input};
 if(!validActor(actor)||!validId(id)||!/^[a-f0-9]{64}$/.test(expectedVersion)||!['OPEN','CLOSED','ARCHIVED'].includes(next))return failure('denied');
 const result=await runPostgresTransaction(pool,async tx=>{
  await lock(tx,true);const user=await account(tx,actor);
  if(!user)return failure('denied');
  const rows=await groupRows(tx,id),group=multiCohortGroupSummary(id,rows);
  if(!group||!rows.every(s=>managerCanAccessDemand(user,s)))return failure('denied');
  if(version(id,rows)!==expectedVersion||!groupTransitionAllowed(group.status,next))return failure('conflict');
  if(next==='OPEN'){
   const source=await catalog(tx);
   if(rows.some(row=>surveyCatalogError(row,true,source)))return failure('conflict');
  }
  const latest=Math.max(0,...rows.map(row=>Date.parse(row.updatedAt)).filter(Number.isFinite));
  const stamp=new Date(Math.max(Date.now(),latest+1)).toISOString();
  const updated=rows.map(row=>({...row,status:next,updatedAt:stamp}));
  for(const row of updated){
   const changed=await tx.query('UPDATE '+qualified('demand_survey')+' SET payload=$1::jsonb WHERE id=$2',[JSON.stringify(row),row.id]);
   if(changed.rowCount!==1)throw Error('Group update mismatch');
  }
  await audit(tx,actor,'DEMAND_MULTI_COHORT_GROUP_'+next,id,stamp);
  return {status:'committed',group:multiCohortGroupSummary(id,updated),version:version(id,updated)} as const;
 });
 return result.status==='committed'?result.value:failure(result.status==='uncertain'?'uncertain':'not-written');
}
