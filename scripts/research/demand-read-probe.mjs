import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {demandReadFixture} from './demand-read-fixture.mjs';
import {domainSchemaSql,qualified} from './domain-schema.ts';
import {projectDomainSnapshot} from './domain-projection.ts';
import {prepareSnapshot} from './snapshot-bridge.ts';
import {buildDemandReport} from '../../src/domain/demand-report.ts';
import {aggregateDemand} from '../../src/domain/demand-aggregate.ts';
import {managerCanAccessDemand,exportDemandSummaryCsv,exportDemandQuestionSummaryCsv} from '../../src/domain/course-demand.ts';
import {readPostgresDemandReport,readPostgresDemandAggregate} from './demand-read-model.ts';

test('shared report semantics retain historical scope, latest aggregate responses and text privacy',()=>{
 const s=demandReadFixture(),[a,b,foreign]=s.demandSurveys;
 const report=buildDemandReport(a,s);
 assert.equal(report.participantCount,3);
 assert.equal(report.byQuestion.find(q=>q.id==='text').answeredCount,3);
 assert.equal(report.dependency.status,'ready');
 const aggregate=aggregateDemand([a,b],s.demandResponses);
 assert.equal(aggregate.participantCount,2);
 assert.equal(aggregate.submittedResponseCount,4);
 assert.deepEqual(aggregate.byCourse,[{courseId:'prior',count:2},{courseId:'course',count:1}]);
 assert.doesNotMatch(JSON.stringify({report,aggregate}),/PRIVATE_SYNTHETIC|student-a|student-b/);
 const manager=s.users.find(u=>u.id==='manager-a');
 assert.equal(managerCanAccessDemand(manager,a),true);
 assert.equal(managerCanAccessDemand(manager,foreign),false);
});

test('PostgreSQL demand report and aggregate parity with real permission changes and scoped load',async()=>{
 const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;assert.ok(root);
 const {Pool}=createRequire(join(root,'package.json'))('pg');
 const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:8,connectionTimeoutMillis:5000,statement_timeout:20000});
 let created=false;
 const driver={async connect(){const c=await pool.connect();return {async query(sql,values){
   const result=await c.query(sql,values?[...values]:undefined);
   return {command:result.command,rows:result.rows,rowCount:result.rowCount};
 },release(discard){c.release(discard);}}}};
 const s=demandReadFixture(),[a,b,foreign]=s.demandSurveys;
 const actor={userId:'manager-a',sessionVersion:3},peer={userId:'manager-b',sessionVersion:0};
 const read=(who,id)=>readPostgresDemandReport(driver,who,id);
 const aggregate=(who,ids)=>readPostgresDemandAggregate(driver,who,'demand-a',ids);
 const names=new Map(s.courses.map(c=>[c.id,c.name])),codes=new Map(s.courses.map(c=>[c.id,c.code]));
 const expected=survey=>({status:'ready',data:buildDemandReport(survey,s),
   summaryCsv:exportDemandSummaryCsv(survey,s.demandResponses,names,codes),
   questionsCsv:exportDemandQuestionSummaryCsv(survey,s.demandResponses)});
 const expectedAggregate={status:'ready',data:aggregateDemand([a,b],s.demandResponses)};
 const denied={status:'denied'};
 let checks=0;
 const same=(actual,wanted)=>{assert.deepEqual(actual,wanted);checks++;};
 try{
   await pool.query(domainSchemaSql());created=true;
   assert.equal((await projectDomainSnapshot(driver,s,prepareSnapshot(s).digest)).status,'committed');
   same(await read(actor,a.id),expected(a));same(await read(peer,foreign.id),expected(foreign));
   same(await aggregate(actor,[a.id,b.id]),expectedAggregate);
   for(const userId of ['export-only','stray-student','unverified-root','unknown']){
     same(await read({userId,sessionVersion:0},a.id),denied);
     same(await aggregate({userId,sessionVersion:0},[a.id,b.id]),denied);
   }
   for(const id of ['foreign-demand','unknown',"demand-a' OR 1=1 --"])same(await read(actor,id),denied);
   same(await read(peer,a.id),denied);same(await read({...actor,sessionVersion:2},a.id),denied);
   for(const ids of [[a.id,'foreign-demand'],[a.id,'old-demand'],[a.id,'draft-demand'],[a.id,a.id],[b.id,'unknown']])
     same(await aggregate(actor,ids),denied);
   assert.doesNotMatch(JSON.stringify(await read(actor,a.id)),/PRIVATE_SYNTHETIC|student-a|student-b|SYNTHETIC_VERIFIER/);
   const manager=s.users.find(u=>u.id===actor.userId);
   const writeManager=()=>pool.query('UPDATE '+qualified('account')+' SET payload=$1::jsonb WHERE id=$2',[JSON.stringify(manager),manager.id]);
   manager.sessionVersion=4;await writeManager();same(await read(actor,a.id),denied);
   const renewed={...actor,sessionVersion:4};same(await read(renewed,a.id),expected(a));
   manager.permissions=[];await writeManager();same(await read(renewed,a.id),denied);
   manager.permissions=['demand.manage'];manager.demandScopes=[];await writeManager();same(await read(renewed,a.id),denied);
   manager.demandScopes=[{campusId:'camp',degreeLevelId:'level',majorId:'major'}];manager.deactivatedAt='2026-01-01T00:00:00Z';
   await writeManager();same(await read(renewed,a.id),denied);
   delete manager.deactivatedAt;await writeManager();same(await read(renewed,a.id),expected(a));
   const measures=[];
   for(const count of [1000,10000]){
     await pool.query("DELETE FROM "+qualified('demand_response')+" WHERE ordinal>=1000");
     await pool.query("INSERT INTO "+qualified('demand_response')+"(ordinal,payload) SELECT i+999,jsonb_build_object('id','noise-'||i,'surveyId','foreign-demand','userId','student-b','courseIds',jsonb_build_array('course'),'snapshot',jsonb_build_object('campusId','other-demand-campus','majorId','major','entryYearId','entry'),'updatedAt','2026-01-01T00:00:00Z') FROM generate_series(1,$1::int) i",[count]);
     await pool.query('ANALYZE '+qualified('demand_response'));
     for(let i=0;i<5;i++)same(await read(renewed,a.id),expected(a));
     const samples=[];
     for(let i=0;i<40;i++){const start=performance.now();const value=await read(renewed,a.id);samples.push(performance.now()-start);same(value,expected(a));}
     samples.sort((x,y)=>x-y);
     const pct=p=>Number(samples[Math.ceil(samples.length*p)-1].toFixed(3));
     measures.push({unrelated_responses:count,samples:40,p50_ms:pct(.5),p95_ms:pct(.95),p99_ms:pct(.99)});
     const parallel=await Promise.all(Array.from({length:32},(_,i)=>i%2?aggregate(renewed,[a.id,b.id]):read(renewed,a.id)));
     parallel.forEach((value,i)=>same(value,i%2?expectedAggregate:expected(a)));
   }
   console.log(JSON.stringify({verified:true,adapter:'demand-report',checks,concurrent_reads:64,measurements:measures}));
 }finally{try{if(created)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');}finally{await pool.end();}}
});
