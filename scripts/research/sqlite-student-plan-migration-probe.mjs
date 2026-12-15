import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rehearseStudentPlanImport,readUnchangedStudentBaseline,reconcileStudentPlanSuccessor,captureStudentPlanCheckpoint,verifyStudentPlanCheckpoint} from './sqlite-student-plan-migration.ts';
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

test('post-import reconciliation verifies mixed historical and new scopes without disclosing records',()=>isolated(file=>{
 const src=fixture();let db=connect(file);
 try{
  rehearseStudentPlanImport(db,src);
  assert.deepEqual(reconcileStudentPlanSuccessor(db,src),{plans:2,legacyReceipts:1,newReceipts:0,newPlans:0,changedImportedPlans:0,baselineUnchanged:true});
  const repo=new SqliteStudentPlanRepository(db,()=>true);
  assert.equal(repo.commit(actor,{operationId:'new-a',expectedRevision:1,plan:{...src.studentPlans[0],selectedOfferingIds:['g1']}}).status,'committed');
  assert.equal(repo.commit(actor,{operationId:'new-b',expectedRevision:2,plan:{...src.studentPlans[0],selectedOfferingIds:[]}}).status,'committed');
  db.exec("INSERT INTO successor_actor VALUES('fictional-b','term-a',0,1)");
  const second={...actor,userId:'fictional-b'};
  assert.equal(repo.commit(second,{operationId:'new-a',expectedRevision:0,plan:{id:'new-plan',userId:second.userId,termId:second.termId,selectedOfferingIds:[],updatedAt:'2026-01-03T00:00:00Z'}}).status,'committed');
 }finally{db.close();}
 db=connect(file);
 try{
  assert.deepEqual(reconcileStudentPlanSuccessor(db,src),{plans:3,legacyReceipts:1,newReceipts:3,newPlans:1,changedImportedPlans:1,baselineUnchanged:false});
  assert.deepEqual(counts(db),[3,1,2,1,3,3]);
  assert.throws(()=>readUnchangedStudentBaseline(db,'a'.repeat(64)));
  const different=fixture();different.studentPlans[0].unknownHistoricalField.value=0;
  assert.throws(()=>reconcileStudentPlanSuccessor(db,different));
 }finally{db.close();}
}));

test('reconciliation rejects valid-looking changed latest payload and preserves the database',()=>isolated(file=>{
 const db=connect(file);try{
  const src=fixture();rehearseStudentPlanImport(db,src);
  const repo=new SqliteStudentPlanRepository(db,()=>true);
  assert.equal(repo.commit(actor,{operationId:'new',expectedRevision:1,plan:{...src.studentPlans[0],selectedOfferingIds:['g1']}}).status,'committed');
  db.exec("UPDATE successor_plan SET payload=json_set(payload,'$.selectedOfferingIds',json('[]')) WHERE term_id='term-a'");
  const before=db.prepare('SELECT payload FROM successor_plan ORDER BY term_id').all();
  assert.throws(()=>reconcileStudentPlanSuccessor(db,src));
  assert.deepEqual(db.prepare('SELECT payload FROM successor_plan ORDER BY term_id').all(),before);
  assert.deepEqual(counts(db),[2,1,2,1,1,1]);
 }finally{db.close();}
}));

test('reconciliation rejects audit mismatch, missing receipt chain and altered historical archive',()=>isolated(file=>{
 const db=connect(file);try{
  const src=fixture();rehearseStudentPlanImport(db,src);
  const repo=new SqliteStudentPlanRepository(db,()=>true);
  assert.equal(repo.commit(actor,{operationId:'new-1',expectedRevision:1,plan:{...src.studentPlans[0],selectedOfferingIds:['g1']}}).status,'committed');
  assert.equal(repo.commit(actor,{operationId:'new-2',expectedRevision:2,plan:{...src.studentPlans[0],selectedOfferingIds:[]}}).status,'committed');
  const corruptions=[
   "UPDATE successor_audit SET revision=7 WHERE operation_id='new-1'",
   "DELETE FROM successor_audit WHERE operation_id='new-1';DELETE FROM successor_receipt WHERE operation_id='new-1'",
   "UPDATE successor_legacy_receipt SET payload=json_set(payload,'$.requestHash','"+"d".repeat(64)+"')",
   "UPDATE successor_import_order SET ordinal=8 WHERE ordinal=0",
   "UPDATE successor_import_manifest SET plan_count=3 WHERE id=1",
   "UPDATE successor_plan SET payload=json_set(payload,'$.unknownHistoricalField',0) WHERE term_id='term-b'"
  ];
  // Test actual committed corruptions using a separate in-memory exact copy
  // of the schema and data for every variant (no live file or writer involved).
  for(const sql of corruptions){
   const copy=new DatabaseSync(':memory:');
   try{
    copy.exec('PRAGMA foreign_keys=ON;');
    copy.exec(readFileSync(new URL('./sqlite-student-plan-schema.sql',import.meta.url),'utf8'));
    copy.exec("INSERT INTO successor_actor VALUES('fictional-a','term-a',0,1)");
    rehearseStudentPlanImport(copy,src);
    const r=new SqliteStudentPlanRepository(copy,()=>true);
    assert.equal(r.commit(actor,{operationId:'new-1',expectedRevision:1,plan:{...src.studentPlans[0],selectedOfferingIds:['g1']}}).status,'committed');
    assert.equal(r.commit(actor,{operationId:'new-2',expectedRevision:2,plan:{...src.studentPlans[0],selectedOfferingIds:[]}}).status,'committed');
    copy.exec(sql);assert.throws(()=>reconcileStudentPlanSuccessor(copy,src),undefined,sql);
   }finally{copy.close();}
  }
  assert.equal(reconcileStudentPlanSuccessor(db,src).newReceipts,2);
 }finally{db.close();}
}));

test('trusted checkpoint detects coherent suffix rollback and same-count historical receipt changes',()=>isolated(file=>{
 const src=fixture(),db=connect(file);
 try{
  rehearseStudentPlanImport(db,src);
  const repo=new SqliteStudentPlanRepository(db,()=>true);
  const first={...src.studentPlans[0],selectedOfferingIds:['g1']};
  const second={...src.studentPlans[0],selectedOfferingIds:[]};
  assert.equal(repo.commit(actor,{operationId:'first',expectedRevision:1,plan:first}).status,'committed');
  const earlier=captureStudentPlanCheckpoint(db,src);
  const oldPayload=db.prepare("SELECT payload FROM successor_plan WHERE term_id='term-a'").get().payload;
  assert.equal(repo.commit(actor,{operationId:'second',expectedRevision:2,plan:second}).status,'committed');
  const checkpoint=captureStudentPlanCheckpoint(db,src);
  assert.notDeepEqual(checkpoint,earlier);
  assert.deepEqual(Object.keys(checkpoint).sort(),['digest','version']);
  assert.equal(verifyStudentPlanCheckpoint(db,src,checkpoint).newReceipts,2);
  assert.throws(()=>verifyStudentPlanCheckpoint(db,src,earlier));
  const originalHash=db.prepare("SELECT request_hash FROM successor_receipt WHERE operation_id='first'").get().request_hash;
  db.prepare("UPDATE successor_receipt SET request_hash=? WHERE operation_id='first'").run('e'.repeat(64));
  assert.equal(reconcileStudentPlanSuccessor(db,src).newReceipts,2);
  assert.throws(()=>verifyStudentPlanCheckpoint(db,src,checkpoint));
  db.prepare("UPDATE successor_receipt SET request_hash=? WHERE operation_id='first'").run(originalHash);
  assert.equal(verifyStudentPlanCheckpoint(db,src,checkpoint).newReceipts,2);
  // A deliberately internally consistent earlier synthetic state is not
  // detectable by structural verification alone.
  db.exec("BEGIN IMMEDIATE;DELETE FROM successor_audit WHERE operation_id='second';DELETE FROM successor_receipt WHERE operation_id='second';");
  db.prepare("UPDATE successor_plan SET revision=2,payload=? WHERE term_id='term-a'").run(oldPayload);
  db.exec('COMMIT');
  assert.equal(reconcileStudentPlanSuccessor(db,src).newReceipts,1);
  assert.throws(()=>verifyStudentPlanCheckpoint(db,src,checkpoint));
  assert.equal(verifyStudentPlanCheckpoint(db,src,earlier).newReceipts,1);
  assert.deepEqual(counts(db),[2,1,2,1,1,1]);
 }finally{db.close();}
}));

test('checkpoint survives reopen, rejects changed source inventory and malformed expectations',()=>isolated(file=>{
 const src=fixture();let db=connect(file),checkpoint;
 try{rehearseStudentPlanImport(db,src);checkpoint=captureStudentPlanCheckpoint(db,src);}
 finally{db.close();}
 db=connect(file);
 try{
  assert.deepEqual(captureStudentPlanCheckpoint(db,src),checkpoint);
  assert.equal(verifyStudentPlanCheckpoint(db,src,checkpoint).baselineUnchanged,true);
  for(const wrong of [null,{}, {...checkpoint,version:2}, {...checkpoint,digest:'x'}, {...checkpoint,extra:true}]){
   assert.throws(()=>verifyStudentPlanCheckpoint(db,src,wrong));
  }
  const changed=fixture();changed.academicTerms.push({id:'extra-term'});
  assert.throws(()=>reconcileStudentPlanSuccessor(db,changed));
  assert.throws(()=>verifyStudentPlanCheckpoint(db,changed,checkpoint));
  assert.deepEqual(counts(db),[2,1,2,1,0,0]);
  assert.deepEqual(captureStudentPlanCheckpoint(db,src),checkpoint);
 }finally{db.close();}
}));
