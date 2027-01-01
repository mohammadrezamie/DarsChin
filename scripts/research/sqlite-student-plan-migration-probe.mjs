import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rehearseStudentPlanImport,readUnchangedStudentBaseline} from './sqlite-student-plan-migration.ts';
import {SqliteStudentPlanRepository} from './sqlite-student-plan-repository.ts';
const actor={userId:'fictional-a',termId:'term-a',sessionVersion:0};
const receipt={userId:actor.userId,termId:actor.termId,operationId:'a'.repeat(32),requestHash:'b'.repeat(64),planVersion:'c'.repeat(64)};
const fixture=()=>({users:[{id:actor.userId}],academicTerms:[{id:'term-a'},{id:'term-b'}],studentPlans:[
 {id:'old-a',userId:actor.userId,termId:'term-a',selectedOfferingIds:['retired','g1'],updatedAt:'2026-01-01T00:00:00Z',coursePriorities:{c2:2,c1:1},offeringPriorities:{c1:['g2','g1']},writeVersion:'old-nonce',unknownHistoricalField:{value:null}},
 {id:'old-b',userId:actor.userId,termId:'term-b',selectedOfferingIds:[],updatedAt:'2026-01-02T00:00:00Z',journeyStep:0,wishlistCourseIds:[],coursePriorities:['c2','c1']}
],studentPlanReceipts:[{...receipt}]});
function connect(file){const db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON;PRAGMA synchronous=FULL;');return db;}
function isolated(run){
 const dir=mkdtempSync(join(tmpdir(),'vahedchi-migration-'));const file=join(dir,'synthetic.sqlite');let db=connect(file);
 try{db.exec(readFileSync(new URL('./sqlite-student-plan-schema.sql',import.meta.url),'utf8'));db.exec("INSERT INTO successor_actor VALUES('fictional-a','term-a',0,1)");db.close();db=undefined;run(file);}
 finally{db?.close();rmSync(dir,{recursive:true,force:true});}
}
const counts=db=>['successor_plan','successor_legacy_receipt','successor_import_order','successor_import_manifest','successor_receipt','successor_audit'].map(t=>db.prepare('SELECT count(*) AS n FROM '+t).get().n);
test('baseline preserves historical payload, old receipts, order and absence; same import is idempotent after reopen',()=>isolated(file=>{
 const src=fixture(),original=structuredClone(src);let db=connect(file),first;
 try{first=rehearseStudentPlanImport(db,src);assert.equal(first.status,'imported');assert.deepEqual(counts(db),[2,1,2,1,0,0]);assert.deepEqual(src,original);}
 finally{db.close();}
 db=connect(file);
 try{
  assert.deepEqual(readUnchangedStudentBaseline(db,first.digest),{studentPlans:src.studentPlans,studentPlanReceipts:src.studentPlanReceipts});
  assert.deepEqual(rehearseStudentPlanImport(db,src),{...first,status:'already-imported'});
  const changed=fixture();changed.studentPlans[0].unknownHistoricalField.value=0;
  assert.throws(()=>rehearseStudentPlanImport(db,changed));assert.deepEqual(counts(db),[2,1,2,1,0,0]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
}));
test('orphan, duplicate, foreign, malformed and secret-bearing identity projection rejected; transaction failure restores empty target',()=>isolated(file=>{
 const db=connect(file);
 try{
  const variants=[
   s=>s.users.push(s.users[0]),s=>s.academicTerms.pop(),s=>s.studentPlans.push({...s.studentPlans[0],id:'duplicate-scope'}),
   s=>s.studentPlanReceipts.push(s.studentPlanReceipts[0]),s=>s.studentPlanReceipts[0].termId='unknown',
   s=>s.studentPlanReceipts[0].planVersion='invalid',s=>s.users[0].password='synthetic-rejected-marker',
   s=>{s.users[0].id='missing';s.studentPlans.forEach(p=>p.userId='missing');s.studentPlanReceipts[0].userId='missing';}
  ];
  for(const mutate of variants){const s=fixture();mutate(s);assert.throws(()=>rehearseStudentPlanImport(db,s));assert.deepEqual(counts(db),[0,0,0,0,0,0]);}
  db.exec("CREATE TRIGGER reject_legacy BEFORE INSERT ON successor_legacy_receipt BEGIN SELECT RAISE(ABORT,'synthetic failure');END;");
  assert.throws(()=>rehearseStudentPlanImport(db,fixture()));assert.deepEqual(counts(db),[0,0,0,0,0,0]);
 }finally{db.close();}
}));
test('legacy receipt cannot replay as a new numeric command; new write prevents baseline rollback',()=>isolated(file=>{
 const db=connect(file);
 try{
  const src=fixture(),initial=rehearseStudentPlanImport(db,src),repo=new SqliteStudentPlanRepository(db,()=>true);
  assert.deepEqual(repo.receipt(actor,receipt.operationId),{status:'unavailable'});
  const plan={...src.studentPlans[0],selectedOfferingIds:['g1']};
  assert.deepEqual(repo.commit(actor,{operationId:receipt.operationId,expectedRevision:1,plan}),{status:'operation-mismatch'});
  assert.equal(repo.read(actor).value.revision,1);
  assert.deepEqual(repo.commit(actor,{operationId:'fresh',expectedRevision:1,plan}),{status:'committed',receipt:{operationId:'fresh',revision:2}});
  assert.throws(()=>readUnchangedStudentBaseline(db,initial.digest));assert.throws(()=>rehearseStudentPlanImport(db,src));
  assert.deepEqual(counts(db),[2,1,2,1,1,1]);assert.equal(repo.read(actor).value.revision,2);
 }finally{db.close();}
}));
test('absent collections are distinct from present empty arrays',()=>isolated(file=>{
 const db=connect(file);try{
 const source={users:[{id:actor.userId}],academicTerms:[{id:'term-a'}]};
 const first=rehearseStudentPlanImport(db,source);assert.deepEqual(readUnchangedStudentBaseline(db,first.digest),{});
 assert.throws(()=>rehearseStudentPlanImport(db,{...source,studentPlans:[],studentPlanReceipts:[]}));
 }finally{db.close();}
}));

test('index tampering fails reconciliation even when archived payload bytes are unchanged',()=>isolated(file=>{
 const db=connect(file);try{
 const first=rehearseStudentPlanImport(db,fixture());
 db.exec("UPDATE successor_legacy_receipt SET operation_id='different'");
 assert.throws(()=>readUnchangedStudentBaseline(db,first.digest));
 assert.throws(()=>rehearseStudentPlanImport(db,fixture()));
 }finally{db.close();}
}));

test('same plan payload with changed identity inventory is not an identical source import',()=>isolated(file=>{
 const db=connect(file);try{
 const original=fixture(),first=rehearseStudentPlanImport(db,original);
 const changed=fixture();changed.academicTerms.push({id:'extra-term'});
 assert.throws(()=>rehearseStudentPlanImport(db,changed));
 assert.deepEqual(readUnchangedStudentBaseline(db,first.digest),{studentPlans:original.studentPlans,studentPlanReceipts:original.studentPlanReceipts});
 }finally{db.close();}
}));
