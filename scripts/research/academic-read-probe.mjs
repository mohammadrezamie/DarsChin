import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {academicReadFixture} from './academic-read-fixture.mjs';
import {domainSchemaSql,qualified} from './domain-schema.ts';
import {projectDomainSnapshot} from './domain-projection.ts';
import {prepareSnapshot} from './snapshot-bridge.ts';
import {planningReadModel,readPostgresAcademicModel} from './academic-read-model.ts';

test('academic read model preserves chart, term, history and wishlist rules',()=>{
  const s=academicReadFixture();
  const a=planningReadModel('student-a',s),b=planningReadModel('student-b',s);
  assert.equal(a.status,'ready');assert.equal(b.status,'ready');
  assert.deepEqual(a.wishlist.map(c=>c.id),['course']);
  assert.deepEqual(b.wishlist.map(c=>c.id),['prior','course']);
  assert.deepEqual(a.offerings.map(o=>o.id),['g1','g2']);
  assert.deepEqual(a.passedCourses.map(p=>p.id),['past']);
  assert.equal(a.plan.id,'legacy-plan');assert.equal(b.plan.id,'new-plan');
  assert.deepEqual(planningReadModel('no-profile',s),{status:'needs-setup'});
  s.studentProfiles[0].currentTermId='historical';
  assert.equal(planningReadModel('student-a',s).term,null);
  assert.equal(planningReadModel('student-a',s).plan,null);
  s.studentProfiles[0].currentTermId='term';
  s.curricula[0].status='archived';
  assert.equal(planningReadModel('student-a',s).chart.id,'chart');
  delete s.studentProfiles[0].curriculumId;
  assert.equal(planningReadModel('student-a',s).chart,null);
  s.curricula[0].status='active';
  s.curricula.push({...s.curricula[0],id:'duplicate-chart'});
  assert.equal(planningReadModel('student-a',s).wishlist,null);
});

test('real PostgreSQL reads match the shared model, deny stale sessions and measure scoped lookup',async()=>{
  const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;assert.ok(root);
  const {Pool}=createRequire(join(root,'package.json'))('pg');
  const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:8,connectionTimeoutMillis:5000,statement_timeout:20000});
  let created=false;
  const driver={async connect(){
    const c=await pool.connect();return {async query(sql,values){
      const r=await c.query(sql,values?[...values]:undefined);return {command:r.command,rows:r.rows,rowCount:r.rowCount};
    },release(discard){c.release(discard);}};
  }};
  const s=academicReadFixture();
  const actor={userId:'student-a',sessionVersion:3},peer={userId:'student-b',sessionVersion:0};
  const read=a=>readPostgresAcademicModel(driver,a);
  const parity=async(a)=>assert.deepEqual(await read(a),planningReadModel(a.userId,s));
  const update=async(table,id,value)=>pool.query('UPDATE '+qualified(table)+' SET payload=$1::jsonb WHERE '+(table==='student_profile'?'user_id':'id')+'=$2',[JSON.stringify(value),id]);
  try{
    await pool.query(domainSchemaSql());created=true;
    const projected=await projectDomainSnapshot(driver,s,prepareSnapshot(s).digest);
    assert.equal(projected.status,'committed');
    await parity(actor);await parity(peer);
    assert.deepEqual(await read({userId:'no-profile',sessionVersion:0}),{status:'needs-setup'});
    for(const invalid of [{...actor,sessionVersion:2},{...actor,sessionVersion:-1},{...actor,userId:"student-a' OR 1=1 --"},{...actor,userId:'unknown'}])
      assert.deepEqual(await read(invalid),{status:'denied'});
    assert.doesNotMatch(JSON.stringify(await read(actor)),/SYNTHETIC_VERIFIER|requestHash|student-b/);
    s.users[0].sessionVersion=4;await update('account','student-a',s.users[0]);
    assert.deepEqual(await read(actor),{status:'denied'});
    const renewed={...actor,sessionVersion:4};await parity(renewed);
    s.users[0].deactivatedAt='2026-01-01T00:00:00Z';await update('account','student-a',s.users[0]);
    assert.deepEqual(await read(renewed),{status:'denied'});await parity(peer);
    delete s.users[0].deactivatedAt;await update('account','student-a',s.users[0]);
    s.studentProfiles[0].currentTermId='historical';await update('student_profile','student-a',s.studentProfiles[0]);await parity(renewed);
    delete s.studentProfiles[0].currentTermId;await update('student_profile','student-a',s.studentProfiles[0]);await parity(renewed);
    s.curricula[0].status='archived';await update('curriculum','chart',s.curricula[0]);await parity(renewed);
    delete s.studentProfiles[0].curriculumId;await update('student_profile','student-a',s.studentProfiles[0]);await parity(renewed);
    s.curricula[0].status='active';await update('curriculum','chart',s.curricula[0]);
    s.curricula.push({...s.curricula[0],id:'duplicate-chart'});
    await pool.query('INSERT INTO '+qualified('curriculum')+'(ordinal,payload) VALUES(99,$1::jsonb)',[JSON.stringify(s.curricula.at(-1))]);await parity(renewed);
    // Remove only synthetic duplicate, then compare reads under unrelated load.
    s.curricula.pop();await pool.query("DELETE FROM "+qualified('curriculum')+" WHERE id='duplicate-chart'");
    await parity(renewed);
    const expected=planningReadModel('student-a',s);
    const measures=[];
    for(const count of [1000,10000]){
      await pool.query("DELETE FROM "+qualified('offering')+" WHERE ordinal>=1000");
      await pool.query("INSERT INTO "+qualified('offering')+"(ordinal,payload) SELECT i+999,jsonb_build_object('id','noise-'||i,'termId','term','campusId','other-campus','courseId','course','active',true) FROM generate_series(1,$1::int) i",[count]);
      await pool.query('ANALYZE '+qualified('offering'));
      for(let i=0;i<5;i++)assert.deepEqual(await read(renewed),expected);
      const samples=[];
      for(let i=0;i<40;i++){const start=performance.now();const value=await read(renewed);samples.push(performance.now()-start);assert.deepEqual(value,expected);}
      samples.sort((a,b)=>a-b);
      const percentile=p=>Number(samples[Math.ceil(samples.length*p)-1].toFixed(3));
      measures.push({unrelated_offerings:count,samples:samples.length,p50_ms:percentile(.5),p95_ms:percentile(.95),p99_ms:percentile(.99)});
      const concurrent=await Promise.all(Array.from({length:32},(_,i)=>read(i%2?peer:renewed)));
      concurrent.forEach((value,i)=>assert.deepEqual(value,planningReadModel(i%2?'student-b':'student-a',s)));
    }
    console.log(JSON.stringify({verified:true,adapter:'academic-read-model',scoped_concurrent_reads:64,measurements:measures}));
  }finally{try{if(created)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');}finally{await pool.end();}}
});
