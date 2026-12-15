/** Isolated SQLite reference for the successor student-plan module.
 * No HTTP mounting, actual login, migration, production path or V1 writer.
 * Actor supplied by trusted server boundary; synthetic probe uses fixtures.
 */
import type {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import type {StudentPlan} from '../../src/types';
import {canonical,validActor,validId,validPlan,validRevision,MAX_REVISION,type PlanActor,type PlanCommand,type PlanCommitOutcome,type PlanReadOutcome,type PlanReceipt,type PlanSnapshot} from '../../server/db/postgres-student-plan-repository.ts';
type Validator=(db:DatabaseSync,actor:PlanActor,plan:StudentPlan)=>boolean;
type Row=Record<string,unknown>;
function revision(row:Row):number{
 if(!validRevision(row.revision)||row.revision===0)throw Error('Invalid stored revision');
 return row.revision;
}
export class SqliteStudentPlanRepository{
 private readonly db:DatabaseSync;
 private readonly validate:Validator;
 constructor(db:DatabaseSync,validate:Validator){this.db=db;this.validate=validate;}
 private authorized(a:PlanActor):boolean{
  const row=this.db.prepare('SELECT active,term_id,session_version FROM successor_actor WHERE user_id=?').get(a.userId);
  return row?.active===1&&row.term_id===a.termId&&row.session_version===a.sessionVersion;
 }
 // BEGIN IMMEDIATE serializes authorization, academic validation, plan,
 // receipt and audit. Busy or failed transactions never mean stale revision.
 private transaction<T>(work:()=>T,write:boolean):{status:'committed';value:T}|{status:'not-committed'|'uncertain'}{
  let started=false,committing=false;
  try{
   this.db.exec(write?'BEGIN IMMEDIATE':'BEGIN');started=true;
   const value=work();committing=true;this.db.exec('COMMIT');
   return {status:'committed',value};
  }catch{
   if(started){
    try{this.db.exec('ROLLBACK');}catch{try{this.db.close();}catch{}return {status:'uncertain'};}
    // Conservatively reconcile receipt after any failed COMMIT acknowledgment.
    if(committing){try{this.db.close();}catch{}return {status:'uncertain'};}
   }
   return {status:'not-committed'};
  }
 }
 read(input:PlanActor):PlanReadOutcome<PlanSnapshot>{
  const actor={...input};
  if(!validActor(actor))return {status:'invalid'};
  const result=this.transaction<PlanReadOutcome<PlanSnapshot>>(()=>{
   if(!this.authorized(actor))return {status:'denied'};
   const row=this.db.prepare('SELECT plan_id,revision,payload FROM successor_plan WHERE user_id=? AND term_id=?').get(actor.userId,actor.termId);
   if(!row)return {status:'missing'};
   if(typeof row.payload!=='string')throw Error('Invalid stored payload');
   const plan:unknown=JSON.parse(row.payload);
   if(!validPlan(plan,actor)||plan.id!==row.plan_id)throw Error('Invalid stored plan');
   return {status:'found',value:{revision:revision(row),plan}};
  },false);
  return result.status==='committed'?result.value:{status:'unavailable'};
 }
 receipt(input:PlanActor,operationId:string):PlanReadOutcome<PlanReceipt>{
  const actor={...input};
  if(!validActor(actor)||!validId(operationId))return {status:'invalid'};
  const result=this.transaction<PlanReadOutcome<PlanReceipt>>(()=>{
   if(!this.authorized(actor))return {status:'denied'};
   if(this.db.prepare('SELECT 1 FROM successor_legacy_receipt WHERE user_id=? AND term_id=? AND operation_id=?').get(actor.userId,actor.termId,operationId))return {status:'unavailable'};
   const row=this.db.prepare('SELECT revision FROM successor_receipt WHERE user_id=? AND term_id=? AND operation_id=?').get(actor.userId,actor.termId,operationId);
   return row?{status:'found',value:{operationId,revision:revision(row)}}:{status:'missing'};
  },false);
  return result.status==='committed'?result.value:{status:'unavailable'};
 }
 commit(input:PlanActor,command:PlanCommand):PlanCommitOutcome{
  const actor={...input},operationId=command.operationId,expected=command.expectedRevision;
  if(!validActor(actor)||!validId(operationId)||!validRevision(expected)||expected===MAX_REVISION)return {status:'invalid'};
  let plan:StudentPlan,encoded:string,fingerprint:string;
  try{
   encoded=canonical(command.plan);const parsed:unknown=JSON.parse(encoded);
   if(!validPlan(parsed,actor))return {status:'invalid'};
   plan=parsed;fingerprint=createHash('sha256').update(canonical([expected,plan])).digest('hex');
  }catch{return {status:'invalid'};}
  const result=this.transaction<PlanCommitOutcome>(()=>{
   if(!this.authorized(actor))return {status:'denied'};
   if(this.db.prepare('SELECT 1 FROM successor_legacy_receipt WHERE user_id=? AND term_id=? AND operation_id=?').get(actor.userId,actor.termId,operationId))return {status:'operation-mismatch'};
   const prior=this.db.prepare('SELECT revision,request_hash FROM successor_receipt WHERE user_id=? AND term_id=? AND operation_id=?').get(actor.userId,actor.termId,operationId);
   if(prior)return prior.request_hash===fingerprint?{status:'committed',receipt:{operationId,revision:revision(prior)}}:{status:'operation-mismatch'};
   const current=this.db.prepare('SELECT plan_id,revision FROM successor_plan WHERE user_id=? AND term_id=?').get(actor.userId,actor.termId);
   if((current?revision(current):0)!==expected)return {status:'conflict'};
   if(current&&current.plan_id!==plan.id)return {status:'invalid'};
   if(this.validate(this.db,actor,structuredClone(plan))!==true)return {status:'denied'};
   const next=expected+1;
   const write=current?
    this.db.prepare('UPDATE successor_plan SET revision=?,payload=? WHERE user_id=? AND term_id=? AND revision=?').run(next,encoded,actor.userId,actor.termId,expected):
    this.db.prepare('INSERT INTO successor_plan VALUES(?,?,?,?,?)').run(actor.userId,actor.termId,plan.id,next,encoded);
   if(Number(write.changes)!==1)throw Error('Invalid write count');
   this.db.prepare('INSERT INTO successor_receipt VALUES(?,?,?,?,?)').run(actor.userId,actor.termId,operationId,next,fingerprint);
   this.db.prepare('INSERT INTO successor_audit VALUES(?,?,?,?)').run(actor.userId,actor.termId,operationId,next);
   return {status:'committed',receipt:{operationId,revision:next}};
  },true);
  return result.status==='committed'?result.value:result;
 }
}
