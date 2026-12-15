// Test-owned sequential handoff only. Never accept production database paths.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {SqliteStudentPlanRepository} from './sqlite-student-plan-repository.ts';
assert.equal(process.argv.length,4);
const dir=realpathSync(process.argv[2]),phase=process.argv[3];
assert.ok(['prefix','finish'].includes(phase));
assert.equal(dirname(dir),realpathSync(tmpdir()));
assert.match(basename(dir),/^vahedchi-student-handoff-[A-Za-z0-9]+$/);
assert.equal(resolve(process.argv[2]),dir);
const file=join(dir,'student-plan.sqlite');
assert.ok(lstatSync(file).isFile());assert.equal(realpathSync(file),file);
const fixture=JSON.parse(readFileSync(new URL('./student-plan-parity-v1.json',import.meta.url),'utf8'));
const db=new DatabaseSync(file);
try{
 db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;PRAGMA synchronous=FULL;');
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
 }else{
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
 }
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
}finally{db.close();}
