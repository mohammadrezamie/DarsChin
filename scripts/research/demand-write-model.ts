/** Isolated research-only demand-response write adapter.
 * Actor comes from verified server authentication. Coarse table locks are
 * intentionally conservative for this rehearsal, not a production design.
 */
import type {Curriculum,DemandResponse,DemandSurvey,EntryYear,StudentAcademicProfile,User} from '../../src/types';
import {checkDemandAudience,demandResponseVersion,prepareDemandResponse,type DemandSubmission} from '../../server/utils/demand-response-policy.ts';
import {runPostgresTransaction,type PostgresTransaction,type PostgresTransactionPool} from '../../server/db/postgres-transaction.ts';
import {qualified} from './domain-schema.ts';

export type DemandWriteActor=Readonly<{userId:string;sessionVersion:number}>;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.trim()===id&&id.length>0&&id.length<=120;
const actorValid=(a:DemandWriteActor)=>validId(a.userId)&&Number.isSafeInteger(a.sessionVersion)&&a.sessionVersion>=0;
const lockTables=['account','curriculum','entry_year','student_profile','demand_survey','demand_response','response_course'];
type Context={status:'ready';actor:Pick<User,'id'|'name'>;survey:DemandSurvey;profile:StudentAcademicProfile;previous?:DemandResponse};
type Failure={status:'denied'|'ambiguous'|'conflict'|'not-written'|'uncertain'};
type Rejected=NonNullable<ReturnType<typeof checkDemandAudience>>;
async function context(tx:PostgresTransaction,actor:DemandWriteActor,surveyId:string,write:boolean):Promise<Context|Failure|Rejected>{
  // Prevent a concurrent permission, profile, chart, window or response
  // update between authorization and commit. Locks are acquired in one
  // fixed order; SQL errors fail closed through the transaction runner.
  await tx.query('LOCK TABLE '+lockTables.map(qualified).join(',')+' IN '+(write?'SHARE ROW EXCLUSIVE':'SHARE')+' MODE');
  const account=(await tx.query("SELECT id,payload->>'name' AS name FROM "+qualified('account')+
    " WHERE id=$1 AND COALESCE(NULLIF(payload->'sessionVersion','null'::jsonb),'0'::jsonb)=to_jsonb($2::bigint) AND (NOT(payload ? 'deactivatedAt') OR payload->'deactivatedAt' IN ('null'::jsonb,'\"\"'::jsonb))",
    [actor.userId,actor.sessionVersion])).rows[0];
  if(!account||typeof account.name!=='string')return {status:'denied'};
  const profile=(await tx.query('SELECT payload FROM '+qualified('student_profile')+' WHERE user_id=$1',[actor.userId])).rows[0]?.payload as StudentAcademicProfile|undefined;
  const survey=(await tx.query('SELECT payload FROM '+qualified('demand_survey')+' WHERE id=$1',[surveyId])).rows[0]?.payload as DemandSurvey|undefined;
  if(!profile||!survey)return {status:'denied'};
  const charts=(await tx.query('SELECT payload FROM '+qualified('curriculum')+' WHERE university_id=$1 AND campus_id=$2 AND degree_level_id=$3 AND major_id=$4 AND entry_year_id=$5 ORDER BY ordinal',
    [profile.universityId,profile.campusId,profile.degreeLevelId,profile.majorId,profile.entryYearId])).rows.map(r=>r.payload as Curriculum);
  const years=(await tx.query('SELECT payload FROM '+qualified('entry_year')+' WHERE id=$1',[profile.entryYearId])).rows.map(r=>r.payload as EntryYear);
  const audience=checkDemandAudience(survey,profile,charts,years);
  if(write&&audience)return audience.httpStatus===404?{status:'denied'}:audience;
  const matches=(await tx.query('SELECT payload FROM '+qualified('demand_response')+' WHERE survey_id=$1 AND user_id=$2 ORDER BY ordinal',[surveyId,actor.userId])).rows;
  // A fresh read can reconcile an existing own response after the window
  // closes or the profile changes. It never grants permission to revise it.
  if(!write&&audience?.httpStatus===404&&!matches.length)return {status:'denied'};
  if(matches.length>1)return {status:'ambiguous'};
  return {status:'ready',actor:{id:actor.userId,name:account.name},profile,survey,previous:matches[0]?.payload as DemandResponse|undefined};
}
export async function readPostgresDemandResponse(pool:PostgresTransactionPool,input:DemandWriteActor,surveyId:string){
  const actor={...input};
  if(!actorValid(actor)||!validId(surveyId))return {status:'denied'} as const;
  const result=await runPostgresTransaction(pool,async tx=>{
    const c=await context(tx,actor,surveyId,false);
    if(c.status!=='ready')return c;
    return {status:'ready',response:c.previous??null,version:demandResponseVersion(actor.userId,surveyId,c.previous)} as const;
  });
  return result.status==='committed'?result.value:{status:'uncertain'} as const;
}
export async function writePostgresDemandResponse(pool:PostgresTransactionPool,input:DemandWriteActor,surveyId:string,
  expectedVersion:string,submission:DemandSubmission){
  const actor={...input};
  if(!actorValid(actor)||!validId(surveyId)||typeof expectedVersion!=='string'||!/^[a-f0-9]{64}$/.test(expectedVersion))
    return {status:'denied'} as const;
  // Detach request values before any await. The HTTP schema remains the
  // intended input boundary; this function is not a client-callable route.
  let body:DemandSubmission;
  try{body=structuredClone(submission);}catch{return {status:'denied'} as const;}
  const result=await runPostgresTransaction(pool,async tx=>{
    const c=await context(tx,actor,surveyId,true);
    if(c.status!=='ready')return c;
    if(demandResponseVersion(actor.userId,surveyId,c.previous)!==expectedVersion)return {status:'conflict'} as const;
    const prepared=prepareDemandResponse(c.survey,c.profile,c.actor,body,c.previous);
    if(prepared.status!=='ready')return prepared;
    const response=prepared.response;
    if(c.previous){
      const changed=await tx.query('UPDATE '+qualified('demand_response')+' SET payload=$1::jsonb WHERE id=$2 AND survey_id=$3 AND user_id=$4',
        [JSON.stringify(response),response.id,surveyId,actor.userId]);
      if(changed.rowCount!==1)throw Error('Response update mismatch');
    }else{
      await tx.query('INSERT INTO '+qualified('demand_response')+'(ordinal,payload) SELECT COALESCE(MAX(ordinal),-1)+1,$1::jsonb FROM '+qualified('demand_response'),[JSON.stringify(response)]);
    }
    await tx.query('DELETE FROM '+qualified('response_course')+' WHERE response_id=$1',[response.id]);
    for(let i=0;i<response.courseIds.length;i++)
      await tx.query('INSERT INTO '+qualified('response_course')+'(ordinal,response_id,position,course_id) SELECT COALESCE(MAX(ordinal),-1)+1,$1,$2,$3 FROM '+qualified('response_course'),
        [response.id,i,response.courseIds[i]]);
    const changedProfile=await tx.query('UPDATE '+qualified('student_profile')+" SET payload=jsonb_set(payload,'{studentNumber}',to_jsonb($1::text),true) WHERE user_id=$2",
      [response.studentNumber,actor.userId]);
    if(changedProfile.rowCount!==1)throw Error('Profile update mismatch');
    return {status:'committed',response,version:demandResponseVersion(actor.userId,surveyId,response)} as const;
  });
  return result.status==='committed'?result.value:{status:result.status==='uncertain'?'uncertain':'not-written'} as const;
}
