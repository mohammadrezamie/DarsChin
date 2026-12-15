// Test-owned sequential handoff only. Never accept production database paths.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {SqliteStudentPlanRepository} from './sqlite-student-plan-repository.ts';
import {rehearseStudentPlanImport,readUnchangedStudentBaseline,reconcileStudentPlanSuccessor,captureStudentPlanCheckpoint,verifyStudentPlanCheckpoint} from './sqlite-student-plan-migration.ts';
assert.equal(process.argv.length,4);
const dir=realpathSync(process.argv[2]),phase=process.argv[3];
assert.ok(['prefix','finish','legacy-import','legacy-backup','legacy-verify','legacy-restore-verify','legacy-stale-verify','compatibility-import','compatibility-verify'].includes(phase));
assert.equal(dirname(dir),realpathSync(tmpdir()));
assert.match(basename(dir),/^vahedchi-student-handoff-[A-Za-z0-9]+$/);
assert.equal(resolve(process.argv[2]),dir);
const file=join(dir,'student-plan.sqlite');
assert.ok(lstatSync(file).isFile());assert.equal(realpathSync(file),file);
const fixture=JSON.parse(readFileSync(new URL('./student-plan-parity-v1.json',import.meta.url),'utf8'));
const verificationOnly=['legacy-restore-verify','legacy-stale-verify'].includes(phase);
const db=new DatabaseSync(file,{readOnly:verificationOnly});
function loadCheckpoint(){
 const path=join(dir,'trusted-checkpoint.json');
 const info=lstatSync(path);
 assert.ok(info.isFile());assert.equal(realpathSync(path),path);assert.ok(info.size<=256);
 return JSON.parse(readFileSync(path,'utf8'));
}
function takeBackup(path){
 assert.equal(existsSync(path),false);
 db.prepare('VACUUM INTO ?').run(path);
 assert.ok(lstatSync(path).isFile());assert.equal(realpathSync(path),path);
}
try{
 db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;');
 if(!verificationOnly)db.exec('PRAGMA synchronous=FULL;');
 const actual=db.prepare('SELECT user_id,term_id,session_version,active FROM successor_actor ORDER BY user_id').all().map(row=>({...row}));
 assert.deepEqual(actual,[
  {user_id:'fictional-a',term_id:'term-a',session_version:0,active:1},
  {user_id:'fictional-b',term_id:'term-a',session_version:0,active:1}
 ]);
 const counts=()=>['successor_plan','successor_receipt','successor_audit','successor_legacy_receipt','successor_import_manifest'].map(t=>db.prepare('SELECT count(*) AS n FROM '+t).get().n);
 const repository=new SqliteStudentPlanRepository(db,(tx,a,p)=>{
  const groups=new Set(tx.prepare('SELECT group_id FROM successor_allowed_group WHERE user_id=? AND term_id=?').all(a.userId,a.termId).map(r=>r.group_id));
  return p.selectedOfferingIds.every(id=>groups.has(id));
 });
 if(phase==='prefix'){
  assert.deepEqual(counts(),[0,0,0,0,0]);
  const c=fixture.cases[0];assert.deepEqual(repository.commit(c.actor,c.command),c.expected);
  assert.deepEqual(counts(),[1,1,1,0,0]);
 }else if(phase==='finish'){
  assert.deepEqual(counts(),[2,4,4,0,0]);
  // Only successful operations should replay; failed stale operations need not
  // have the same outcome after later revisions. No re-execution of denials.
  for(const c of fixture.cases.filter(c=>c.expected.status==='committed')){
   assert.deepEqual(repository.commit(c.actor,c.command),c.expected,c.id);
  }
  for(const row of fixture.final)assert.deepEqual(repository.read(row.actor),{status:'found',value:{revision:row.revision,plan:row.plan}});
  const {actor,plan}=fixture.final[0];
  assert.deepEqual(repository.commit(actor,{operationId:'handoff-node',expectedRevision:3,plan:{...plan,wishlistCourseIds:['handoff-course']}}),{status:'committed',receipt:{operationId:'handoff-node',revision:4}});
  assert.deepEqual(counts(),[2,5,5,0,0]);
 }else if(phase.startsWith('compatibility-')){
  const fixture=JSON.parse(readFileSync(new URL('./student-plan-compatibility-v1.json',import.meta.url),'utf8'));
  assert.equal(fixture.version,1);
  if(phase==='compatibility-import')assert.deepEqual(counts(),[0,0,0,0,0]);
  const result=rehearseStudentPlanImport(db,fixture.source);
  assert.equal(result.status,phase==='compatibility-import'?'imported':'already-imported');
  assert.deepEqual(readUnchangedStudentBaseline(db,result.digest),{studentPlans:fixture.source.studentPlans});
  assert.deepEqual(counts(),[9,0,0,0,1]);
 }else{
  const recovery=JSON.parse(readFileSync(new URL('./student-plan-recovery-v1.json',import.meta.url),'utf8'));
  assert.equal(recovery.version,1);
  const {source,actor,command}=recovery;
  const legacy=source.studentPlanReceipts[0];
  if(phase==='legacy-import'){
   assert.deepEqual(counts(),[0,0,0,0,0]);
   const result=rehearseStudentPlanImport(db,source);
   assert.equal(result.status,'imported');
   assert.deepEqual(counts(),[3,0,0,1,1]);
   assert.deepEqual(readUnchangedStudentBaseline(db,result.digest),{studentPlans:source.studentPlans,studentPlanReceipts:source.studentPlanReceipts});
   assert.deepEqual(rehearseStudentPlanImport(db,source),{...result,status:'already-imported'});
   takeBackup(join(dir,'baseline.sqlite'));
  }else if(verificationOnly){
   const expected=loadCheckpoint();
   const structural=reconcileStudentPlanSuccessor(db,source);
   assert.equal(structural.plans,3);assert.equal(structural.legacyReceipts,1);
   if(phase==='legacy-restore-verify'){
    assert.deepEqual(counts(),[3,1,1,1,1]);
    assert.deepEqual(verifyStudentPlanCheckpoint(db,source,expected),structural);
    assert.equal(structural.newReceipts,1);
    assert.deepEqual(repository.read(actor),{status:'found',value:{revision:2,plan:command.plan}});
   }else{
    // This older physical backup is valid and internally consistent. Only
    // the separately retained newer checkpoint reveals its missing write.
    assert.deepEqual(counts(),[3,0,0,1,1]);
    assert.equal(structural.baselineUnchanged,true);
    assert.equal(structural.newReceipts,0);
    assert.throws(()=>verifyStudentPlanCheckpoint(db,source,expected),/Invalid or non-reconciling student plan baseline/);
    assert.deepEqual(repository.read(actor),{status:'found',value:{revision:1,plan:source.studentPlans[0]}});
   }
  }else{
   assert.deepEqual(counts(),[3,1,1,1,1]);
   assert.deepEqual(repository.read(actor),{status:'found',value:{revision:2,plan:command.plan}});
   assert.deepEqual(repository.receipt(actor,legacy.operationId),{status:'unavailable'});
   assert.deepEqual(repository.commit(actor,command),{status:'committed',receipt:{operationId:command.operationId,revision:2}});
   assert.deepEqual(repository.commit(actor,{...command,operationId:legacy.operationId}),{status:'operation-mismatch'});
   const manifest=db.prepare('SELECT digest FROM successor_import_manifest WHERE id=1').get();
   assert.throws(()=>readUnchangedStudentBaseline(db,manifest.digest));
   assert.throws(()=>rehearseStudentPlanImport(db,source));
   const stored=db.prepare('SELECT payload FROM successor_legacy_receipt').get();
   assert.deepEqual(JSON.parse(stored.payload),legacy);
   const archive=db.prepare("SELECT payload,revision FROM successor_plan WHERE user_id='fictional-a' AND term_id='term-b'").get();
   assert.equal(archive.revision,1);assert.deepEqual(JSON.parse(archive.payload),source.studentPlans[1]);
   const backup=join(dir,'backup.sqlite');
   if(phase==='legacy-backup'){
    // The Rust test has closed all writers before this phase. Retain the
    // source's trusted checkpoint separately, never derive it from a restore.
    const expected=captureStudentPlanCheckpoint(db,source);
    takeBackup(backup);
    const copy=new DatabaseSync(backup,{readOnly:true});
    try{
     assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
     assert.deepEqual(copy.prepare('PRAGMA foreign_key_check').all(),[]);
     assert.equal(verifyStudentPlanCheckpoint(copy,source,expected).newReceipts,1);
     for(const table of ['successor_actor','successor_plan','successor_receipt','successor_audit','successor_legacy_receipt','successor_import_manifest','successor_import_order','successor_allowed_group']){
      const rows=connection=>connection.prepare('SELECT * FROM '+table).all().map(row=>JSON.stringify({...row})).sort();
      assert.deepEqual(rows(copy),rows(db),table);
     }
     }finally{copy.close();}
    writeFileSync(join(dir,'trusted-checkpoint.json'),JSON.stringify(expected)+'\n',{flag:'wx',mode:0o600});
   }else{
    assert.ok(lstatSync(backup).isFile());
    assert.equal(verifyStudentPlanCheckpoint(db,source,loadCheckpoint()).newReceipts,1);
   }
  }
 }
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
}finally{db.close();}
