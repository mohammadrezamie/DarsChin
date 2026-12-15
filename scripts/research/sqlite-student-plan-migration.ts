/** Synthetic migration rehearsal only. No path, filesystem, HTTP or V1 access.
 * The input is an explicit projection of a privately validated source, not a
 * whole-database backup. Existing target account mapping is required. */
import type {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import type {StudentPlan} from '../../src/types';
import type {StudentPlanReceipt} from '../../server/db/student-plan-repository';
import {canonical,validId,validPlan} from '../../server/db/postgres-student-plan-repository.ts';
type Projection={users:{id:string}[];academicTerms:{id:string}[];studentPlans?:StudentPlan[];studentPlanReceipts?:StudentPlanReceipt[]};
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const requireValue=(ok:unknown)=>{if(!ok)throw Error('Invalid or non-reconciling student plan baseline');};
const key=(u:string,t:string)=>JSON.stringify([u,t]);
const digest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
function identities(v:unknown):Set<string>{
 requireValue(Array.isArray(v));
 const result=new Set<string>();
 for(const row of v as unknown[]){
  requireValue(record(row)&&Object.keys(row).length===1&&validId(row.id));
  const id=(row as {id:string}).id;requireValue(!result.has(id));result.add(id);
 }
 return result;
}
function validated(value:unknown){
 // Canonical roundtrip validates JSON, preserves optional fields and array
 // order, and detaches input. Never normalize a historical plan.
 const source=JSON.parse(canonical(value)) as Projection;
 requireValue(record(source)&&Object.keys(source).every(k=>['users','academicTerms','studentPlans','studentPlanReceipts'].includes(k)));
 const users=identities(source.users),terms=identities(source.academicTerms);
 const plans=Object.hasOwn(source,'studentPlans')?source.studentPlans:[],receipts=Object.hasOwn(source,'studentPlanReceipts')?source.studentPlanReceipts:[];
 requireValue(Array.isArray(plans)&&Array.isArray(receipts));
 const scopes=new Set<string>(),ids=new Set<string>(),ops=new Set<string>();
 for(const p of plans!){
  requireValue(record(p)&&validId(p.userId)&&validId(p.termId)&&users.has(p.userId)&&terms.has(p.termId)&&validPlan(p,{userId:p.userId,termId:p.termId,sessionVersion:0}));
  const k=key(p.userId,p.termId);requireValue(!scopes.has(k)&&!ids.has(p.id));scopes.add(k);ids.add(p.id);
 }
 for(const r of receipts!){
  requireValue(record(r)&&Object.keys(r).length===5&&validId(r.userId)&&validId(r.termId)&&scopes.has(key(r.userId,r.termId))&&typeof r.operationId==='string'&&/^[a-f0-9]{32}$/.test(r.operationId)&&typeof r.requestHash==='string'&&/^[a-f0-9]{64}$/.test(r.requestHash)&&typeof r.planVersion==='string'&&/^[a-f0-9]{64}$/.test(r.planVersion));
  const k=JSON.stringify([r.userId,r.termId,r.operationId]);requireValue(!ops.has(k));ops.add(k);
 }
 const baseline={...(Object.hasOwn(source,'studentPlans')?{studentPlans:plans}:{}),...(Object.hasOwn(source,'studentPlanReceipts')?{studentPlanReceipts:receipts}:{})};
 return {plans:plans!,receipts:receipts!,baseline,sourceDigest:digest(source)};
}
function count(db:DatabaseSync,table:'successor_plan'|'successor_receipt'|'successor_audit'|'successor_legacy_receipt'|'successor_import_order'){
 return db.prepare('SELECT count(*) AS n FROM '+table).get()?.n;
}
/** Only call inside a transaction, or after all writers are stopped. */
function verifyBaseline(db:DatabaseSync,expected:string){
 const m=db.prepare('SELECT * FROM successor_import_manifest WHERE id=1').get();
 requireValue(m&&m.digest===expected&&count(db,'successor_plan')===m.plan_count&&count(db,'successor_import_order')===m.plan_count&&count(db,'successor_legacy_receipt')===m.receipt_count&&count(db,'successor_receipt')===0&&count(db,'successor_audit')===0);
 const plans=db.prepare('SELECT o.ordinal,p.user_id,p.term_id,p.plan_id,p.revision,p.payload FROM successor_import_order o JOIN successor_plan p ON p.user_id=o.user_id AND p.term_id=o.term_id ORDER BY o.ordinal').all();
 requireValue(plans.length===m!.plan_count&&plans.every((p,i)=>p.ordinal===i&&p.revision===1&&typeof p.payload==='string'&&(()=>{const v=JSON.parse(p.payload);return v.id===p.plan_id&&v.userId===p.user_id&&v.termId===p.term_id;})()));
 const receipts=db.prepare('SELECT ordinal,user_id,term_id,operation_id,payload FROM successor_legacy_receipt ORDER BY ordinal').all();
 requireValue(receipts.length===m!.receipt_count&&receipts.every((r,i)=>r.ordinal===i&&typeof r.payload==='string'&&(()=>{const v=JSON.parse(r.payload);return v.userId===r.user_id&&v.termId===r.term_id&&v.operationId===r.operation_id;})()));
 requireValue((m!.plans_present===1||plans.length===0)&&(m!.receipts_present===1||receipts.length===0));
 const baseline={...(m!.plans_present===1?{studentPlans:plans.map(p=>JSON.parse(p.payload as string))}:{}),...(m!.receipts_present===1?{studentPlanReceipts:receipts.map(r=>JSON.parse(r.payload as string))}:{})};
 requireValue(digest(baseline)===expected);
 return baseline;
}
export function readUnchangedStudentBaseline(db:DatabaseSync,expected:string){
 db.exec('BEGIN');
 try{const result=verifyBaseline(db,expected);db.exec('COMMIT');return result;}
 catch(error){db.exec('ROLLBACK');throw error;}
}
export function rehearseStudentPlanImport(db:DatabaseSync,source:unknown):{status:'imported'|'already-imported';digest:string;plans:number;receipts:number}{
 const {plans,receipts,baseline,sourceDigest}=validated(source);
 const expected=digest(baseline);
 db.exec('BEGIN IMMEDIATE');
 try{
  // Identity equality is a research constraint, not a mapping inferred from
  // names or authority. No grants, actor rows or sessions are created here.
  for(const p of plans)requireValue(db.prepare('SELECT 1 FROM successor_actor WHERE user_id=?').get(p.userId));
  const existing=db.prepare('SELECT digest,source_digest FROM successor_import_manifest WHERE id=1').get();
  if(existing){requireValue(existing.source_digest===sourceDigest);verifyBaseline(db,expected);db.exec('COMMIT');return {status:'already-imported',digest:expected,plans:plans.length,receipts:receipts.length};}
  for(const table of ['successor_plan','successor_receipt','successor_audit','successor_legacy_receipt','successor_import_order'] as const)requireValue(count(db,table)===0);
  plans.forEach((p,i)=>{
   db.prepare('INSERT INTO successor_plan VALUES(?,?,?,?,?)').run(p.userId,p.termId,p.id,1,canonical(p));
   db.prepare('INSERT INTO successor_import_order VALUES(?,?,?)').run(i,p.userId,p.termId);
  });
  receipts.forEach((r,i)=>db.prepare('INSERT INTO successor_legacy_receipt VALUES(?,?,?,?,?)').run(i,r.userId,r.termId,r.operationId,canonical(r)));
  db.prepare('INSERT INTO successor_import_manifest VALUES(1,?,?,?,?,?,?)').run(expected,sourceDigest,plans.length,receipts.length,Number(Object.hasOwn(baseline,'studentPlans')),Number(Object.hasOwn(baseline,'studentPlanReceipts')));
  verifyBaseline(db,expected);
  db.exec('COMMIT');return {status:'imported',digest:expected,plans:plans.length,receipts:receipts.length};
 }catch(error){db.exec('ROLLBACK');throw error;}
}
