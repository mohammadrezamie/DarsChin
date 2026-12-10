import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {demandReadFixture} from './demand-read-fixture.mjs';
import {domainSchemaSql,qualified} from './domain-schema.ts';
import {projectDomainSnapshot} from './domain-projection.ts';
import {prepareSnapshot} from './snapshot-bridge.ts';
import {readPostgresDemandResponse,writePostgresDemandResponse} from './demand-write-model.ts';

test('actual PostgreSQL demand submission atomically stores response, links and profile number',async()=>{
  const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;assert.ok(root);
  const {Pool}=createRequire(join(root,'package.json'))('pg');
  const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:8,connectionTimeoutMillis:5000,statement_timeout:20000});
  let created=false,failProfile=false,loseCommit=false;
  const driver={async connect(){const c=await pool.connect();return {async query(sql,values){
    if(failProfile&&sql.startsWith('UPDATE '+qualified('student_profile'))){failProfile=false;throw Error('Synthetic write failure');}
    const result=await c.query(sql,values?[...values]:undefined);
    if(loseCommit&&sql==='COMMIT'){loseCommit=false;throw Error('Synthetic lost commit response');}
    return {command:result.command,rows:result.rows,rowCount:result.rowCount};
  },release(discard){c.release(discard);}}}};
  const s=demandReadFixture();s.entryYears[0].active=true;
  s.users[1].name='Synthetic peer';
  s.demandSurveys.push({...s.demandSurveys[0],id:'write-survey'});
  const actor={userId:'student-a',sessionVersion:3},peer={userId:'student-b',sessionVersion:0};
  const survey='write-survey',read=(a=actor,id=survey)=>readPostgresDemandResponse(driver,a,id);
  const write=(a,version,body,id=survey)=>writePostgresDemandResponse(driver,a,id,version,body);
  const input={studentNumber:'۱۲۳۴۵۶',courseIds:['prior','course'],anticipatedGraduation:'YES',answers:{choice:'yes',text:'Synthetic answer'}};
  const snapshot=async()=>({
    responses:(await pool.query('SELECT payload FROM '+qualified('demand_response')+' ORDER BY ordinal')).rows,
    links:(await pool.query('SELECT response_id,position,course_id FROM '+qualified('response_course')+' ORDER BY ordinal')).rows,
    profiles:(await pool.query('SELECT payload FROM '+qualified('student_profile')+' ORDER BY ordinal')).rows,
  });
  try{
    await pool.query(domainSchemaSql());created=true;
    assert.equal((await projectDomainSnapshot(driver,s,prepareSnapshot(s).digest)).status,'committed');
    const initial=await read(),peerInitial=await read(peer);
    assert.equal(initial.status,'ready');assert.equal(initial.response,null);assert.notEqual(initial.version,peerInitial.version);
    assert.equal((await read(actor,'demand-a')).status,'ambiguous');
    assert.equal((await read(actor,'foreign-demand')).status,'denied');
    assert.equal((await read({...actor,sessionVersion:2})).status,'denied');
    const before=await snapshot();
    assert.equal((await write(actor,peerInitial.version,input)).status,'conflict');
    assert.equal((await write(actor,initial.version,{...input,courseIds:['nonchart']})).status,'rejected');
    assert.equal((await write(actor,initial.version,{...input,courseIds:['course','course']})).status,'rejected');
    assert.equal((await write(actor,initial.version,{...input,answers:{choice:'unknown'}})).status,'rejected');
    assert.deepEqual(await snapshot(),before);
    failProfile=true;
    assert.equal((await write(actor,initial.version,input)).status,'not-written');
    assert.deepEqual(await snapshot(),before);
    // Two contenders read the same initial version; exactly one may commit.
    const race=await Promise.all([write(actor,initial.version,input),write(actor,initial.version,{...input,courseIds:['course']})]);
    assert.deepEqual(race.map(r=>r.status).sort(),['committed','conflict']);
    const first=race.find(r=>r.status==='committed');
    assert.equal(first.response.studentNumber,'123456');
    assert.deepEqual(await read(),{status:'ready',response:first.response,version:first.version});
    const rows=(await pool.query('SELECT course_id FROM '+qualified('response_course')+' WHERE response_id=$1 ORDER BY position',[first.response.id])).rows;
    assert.deepEqual(rows.map(r=>r.course_id),first.response.courseIds);
    assert.equal((await pool.query("SELECT payload->>'studentNumber' AS n FROM "+qualified('student_profile')+" WHERE user_id='student-a'")).rows[0].n,'123456');
    assert.deepEqual(await read(peer),peerInitial);
    const afterFirst=await snapshot();
    failProfile=true;
    assert.equal((await write(actor,first.version,{...input,studentNumber:'654321',courseIds:[]})).status,'not-written');
    assert.deepEqual(await snapshot(),afterFirst);
    // Lost COMMIT acknowledgment is never treated as a failed write or retried.
    loseCommit=true;
    assert.equal((await write(actor,first.version,{...input,studentNumber:'654321',courseIds:[]})).status,'uncertain');
    const observed=await read();
    assert.equal(observed.status,'ready');assert.equal(observed.response.studentNumber,'654321');
    assert.equal(observed.response.id,first.response.id);assert.equal(observed.response.submittedAt,first.response.submittedAt);
    assert.notEqual(observed.version,first.version);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM '+qualified('response_course')+' WHERE response_id=$1',[first.response.id])).rows[0].n,0);
    assert.equal((await write(actor,first.version,input)).status,'conflict');
    const beforeClosed=await snapshot();
    await pool.query("UPDATE "+qualified('demand_survey')+" SET payload=jsonb_set(payload,'{status}','\"CLOSED\"'::jsonb) WHERE id=$1",[survey]);
    assert.equal((await write(actor,observed.version,input)).status,'rejected');
    assert.deepEqual(await read(),observed);
    assert.deepEqual(await snapshot(),beforeClosed);
    await pool.query("UPDATE "+qualified('demand_survey')+" SET payload=jsonb_set(payload,'{status}','\"OPEN\"'::jsonb) WHERE id=$1",[survey]);
    await pool.query("UPDATE "+qualified('account')+" SET payload=jsonb_set(payload,'{sessionVersion}','4'::jsonb) WHERE id='student-a'");
    assert.equal((await write(actor,observed.version,input)).status,'denied');
    const renewed={...actor,sessionVersion:4};
    assert.deepEqual(await read(renewed),observed);
    const storedProfile=(await pool.query("SELECT payload FROM "+qualified('student_profile')+" WHERE user_id='student-a'")).rows[0].payload;
    await pool.query("UPDATE "+qualified('student_profile')+" SET payload=jsonb_set(payload,'{campusId}','\"other-demand-campus\"'::jsonb) WHERE user_id='student-a'",[]);
    assert.deepEqual(await read(renewed),observed);
    assert.equal((await write(renewed,observed.version,input)).status,'denied');
    await pool.query("UPDATE "+qualified('student_profile')+" SET payload=$1::jsonb WHERE user_id='student-a'",[JSON.stringify(storedProfile)]);
    const peerSaved=await write(peer,peerInitial.version,{...input,studentNumber:'777777'});
    assert.equal(peerSaved.status,'committed');
    assert.equal((await read({...actor,sessionVersion:4})).response.studentNumber,'654321');
    assert.equal((await read(peer)).response.studentNumber,'777777');
    console.log(JSON.stringify({verified:true,adapter:'demand-write',atomic_rollbacks:2,competing_writes:2,committed_winner:1,uncertain_commit_observed:true,isolated_accounts:2}));
  }finally{try{if(created)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');}finally{await pool.end();}}
});
