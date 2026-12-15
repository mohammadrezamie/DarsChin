import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isMainThread,parentPort,workerData,Worker} from 'node:worker_threads';
import {SqliteStudentPlanRepository} from './sqlite-student-plan-repository.ts';
const actor={userId:'fictional-a',termId:'term-a',sessionVersion:0};
const other={...actor,userId:'fictional-b'};
const plan=(a=actor,groups=['g1'])=>({id:JSON.stringify([a.userId,a.termId]),userId:a.userId,termId:a.termId,selectedOfferingIds:groups,updatedAt:'2026-01-01T00:00:00.000Z',coursePriorities:{c2:2,c1:1},offeringPriorities:{c1:['g1','g2']}});
const command=(operationId='op1',expectedRevision=0,p=plan())=>({operationId,expectedRevision,plan:p});
const committed=(operationId,revision)=>({status:'committed',receipt:{operationId,revision}});
function connect(file){
 const db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;PRAGMA synchronous=FULL;');
 return db;
}
function repository(db){
 return new SqliteStudentPlanRepository(db,(tx,a,p)=>{
  const allowed=new Set(tx.prepare('SELECT group_id FROM successor_allowed_group WHERE user_id=? AND term_id=?').all(a.userId,a.termId).map(r=>r.group_id));
  return p.selectedOfferingIds.every(id=>allowed.has(id));
 });
}
async function isolated(run){
 const dir=mkdtempSync(join(tmpdir(),'vahedchi-student-sqlite-'));
 const file=join(dir,'synthetic.sqlite');
 let db;
 try{
  db=connect(file);assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
  db.exec(readFileSync(new URL('./sqlite-student-plan-schema.sql',import.meta.url),'utf8'));
  db.exec("INSERT INTO successor_actor VALUES('fictional-a','term-a',0,1),('fictional-b','term-a',0,1);INSERT INTO successor_allowed_group VALUES('fictional-a','term-a','g1'),('fictional-a','term-a','g2'),('fictional-a','term-b','g1'),('fictional-b','term-a','g1');");
  db.close();db=undefined;
  await run(file);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
}
function worker(file,barrier,op){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{file,barrier,op}});let value;
  w.on('message',x=>{value=x;});w.on('error',reject);w.on('exit',code=>code===0&&value?resolve(value):reject(Error('worker failed')));
 });
}
if(!isMainThread){
 const db=connect(workerData.file);
 try{
  const gate=new Int32Array(workerData.barrier);
  Atomics.add(gate,0,1);Atomics.notify(gate,0);
  const deadline=Date.now()+5000;
  while(Atomics.load(gate,0)<2){if(Date.now()>deadline)throw Error('barrier timeout');Atomics.wait(gate,0,1,100);}
  parentPort.postMessage(repository(db).commit(actor,command(workerData.op)));
 }finally{db.close();}
}else{
 test('real SQLite: identity, exact payload, durable receipt, replay, restart and scope',()=>isolated(file=>{
  let db=connect(file);
  const initial=command();
  try{
   const r=repository(db);
   assert.deepEqual(r.read(actor),{status:'missing'});assert.deepEqual(r.read({...actor,termId:'term-b'}),{status:'denied'});
   assert.deepEqual(r.commit(actor,command('foreign',0,plan(other))),{status:'invalid'});
   assert.deepEqual(r.commit(actor,command('bad',0,plan(actor,['foreign']))),{status:'denied'});
   assert.deepEqual(r.commit(actor,initial),committed('op1',1));assert.deepEqual(r.commit(other,command('op1',0,plan(other))),committed('op1',1));
   assert.deepEqual(r.commit(actor,{...initial,plan:{...initial.plan,coursePriorities:{c1:1,c2:2}}}),committed('op1',1));
   assert.deepEqual(r.commit(actor,{...initial,plan:{...initial.plan,wishlistCourseIds:[]}}),{status:'operation-mismatch'});
   assert.deepEqual(r.commit(actor,command('stale')),{status:'conflict'});
   assert.deepEqual(r.commit(actor,command('identity',1,{...plan(),id:'changed'})),{status:'invalid'});
   assert.deepEqual(r.commit(actor,command('op2',1,{...plan(actor,['g2']),coursePriorities:['c2','c1'],journeyStep:0,wishlistCourseIds:[]})),committed('op2',2));
  }finally{db.close();}
  db=connect(file);
  try{
   const r=repository(db);assert.deepEqual(r.receipt(actor,'op1'),{status:'found',value:{operationId:'op1',revision:1}});
   assert.deepEqual(r.commit(actor,initial),committed('op1',1));assert.equal(r.read(actor).value.revision,2);
   assert.deepEqual(r.read(actor).value.plan.wishlistCourseIds,[]);assert.equal(r.read(actor).value.plan.journeyStep,0);
   assert.deepEqual(r.read(other).value.plan,plan(other));assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  }finally{db.close();}
 }));
 test('failed audit rolls back plan and receipt; revocation and term switch deny old access',()=>isolated(file=>{
  const db=connect(file);
  try{
   const r=repository(db);assert.deepEqual(r.commit(actor,command()),committed('op1',1));
   db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON successor_audit WHEN NEW.operation_id='injected' BEGIN SELECT RAISE(ABORT,'synthetic failure');END;");
   assert.deepEqual(r.commit(actor,command('injected',1,plan(actor,['g2']))),{status:'not-committed'});
   assert.deepEqual(r.receipt(actor,'injected'),{status:'missing'});assert.equal(r.read(actor).value.revision,1);
   db.exec("UPDATE successor_actor SET session_version=1 WHERE user_id='fictional-a'");
   assert.deepEqual(r.commit(actor,command()),{status:'denied'});
   const renewed={...actor,sessionVersion:1};assert.deepEqual(r.commit(renewed,command()),committed('op1',1));
   db.exec("UPDATE successor_actor SET active=0 WHERE user_id='fictional-a'");
   assert.deepEqual(r.read(renewed),{status:'denied'});
   db.exec("UPDATE successor_actor SET active=1,term_id='term-b' WHERE user_id='fictional-a'");
   assert.deepEqual(r.receipt(renewed,'op1'),{status:'denied'});
   const next={...renewed,termId:'term-b'};assert.deepEqual(r.read(next),{status:'missing'});
   assert.deepEqual(r.commit(next,command('op1',0,plan(next))),committed('op1',1));
   assert.equal(db.prepare('SELECT count(*) AS n FROM successor_audit').get().n,2);
  }finally{db.close();}
 }));
 test('two independent SQLite connections have one revision winner, or replay one receipt',async()=>{
  for(const ids of [['a','b'],['same','same']])await isolated(async file=>{
   const gate=new SharedArrayBuffer(4);const outcomes=await Promise.all(ids.map(id=>worker(file,gate,id)));
   assert.deepEqual(outcomes.map(x=>x.status).sort(),ids[0]===ids[1]?['committed','committed']:['committed','conflict']);
   const db=connect(file);
   try{assert.equal(repository(db).read(actor).value.revision,1);for(const table of ['successor_plan','successor_receipt','successor_audit'])assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,1);}
   finally{db.close();}
  });
 });
}

if(isMainThread)test('shared versioned Node/Laravel student-plan command corpus',()=>isolated(file=>{
 const db=connect(file);
 try{
  const fixture=JSON.parse(readFileSync(new URL('./student-plan-parity-v1.json',import.meta.url),'utf8'));
  assert.equal(fixture.version,1);const r=repository(db);
  for(const c of fixture.cases)assert.deepEqual(r.commit(c.actor,c.command),c.expected,c.id);
  for(const row of fixture.final)assert.deepEqual(r.read(row.actor),{status:'found',value:{revision:row.revision,plan:row.plan}});
  for(const table of ['successor_receipt','successor_audit'])assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,4);
 }finally{db.close();}
}));
