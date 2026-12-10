import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {demandReadFixture} from './demand-read-fixture.mjs';
import {domainSchemaSql,qualified} from './domain-schema.ts';
import {projectDomainSnapshot} from './domain-projection.ts';
import {prepareSnapshot} from './snapshot-bridge.ts';
import {createGroupFromDraft,readGroup,transitionGroup} from './demand-management-model.ts';

test('real PostgreSQL group creation and whole-group transitions preserve atomic audit and authorization',async()=>{
 const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;assert.ok(root);
 const {Pool}=createRequire(join(root,'package.json'))('pg');
 const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:8,connectionTimeoutMillis:5000,statement_timeout:20000});
 let created=false,failAudit=false,loseCommit=false,failSecondChild=false,children=0;
 const driver={async connect(){const c=await pool.connect();return {async query(sql,values){
  if(failSecondChild&&sql.startsWith('INSERT INTO '+qualified('demand_survey')+'(')&&++children===2){failSecondChild=false;throw Error('Synthetic partial group failure');}
  if(failAudit&&sql.startsWith('INSERT INTO '+qualified('audit_log')+'(')){failAudit=false;throw Error('Synthetic audit failure');}
  const result=await c.query(sql,values?[...values]:undefined);
  if(loseCommit&&sql==='COMMIT'){loseCommit=false;throw Error('Synthetic lost commit response');}
  return {command:result.command,rows:result.rows,rowCount:result.rowCount};
 },release(discard){c.release(discard);}}}};
 const s=demandReadFixture();
 for(const [name,id] of [['universities','u'],['campuses','camp'],['degreeLevels','level'],['majors','major'],['entryYears','entry']])
  Object.assign(s[name].find(row=>row.id===id),{active:true});
 s.entryYears.find(row=>row.id==='entry').year=1400;
 s.entryYears.push({id:'entry-2',year:1401,active:true});
 s.curricula.push({...s.curricula[0],id:'chart-2',entryYearId:'entry-2'});
 s.curriculumCourses.push({id:'link-second',curriculumId:'chart-2',courseId:'prior',active:true,classification:'MAJOR_REQUIRED'});
 const draftId='management-draft',stamp='2026-01-01T00:00:00Z';
 s.demandMultiCohortDrafts=[{id:draftId,universityId:'u',campusId:'camp',degreeLevelId:'level',majorId:'major',targetTermId:'term',title:'Synthetic group',cohorts:[
  {entryYearId:'entry',curriculumId:'chart',courseIds:['course','prior'],trackIds:[],recommendedMinimumByCourse:{course:1}},
  {entryYearId:'entry-2',curriculumId:'chart-2',courseIds:['prior'],trackIds:[],recommendedMinimumByCourse:{}}
 ],createdAt:stamp,updatedAt:stamp,revision:1}];
 const actor={userId:'manager-a',sessionVersion:3},peer={userId:'manager-b',sessionVersion:0};
 const create=(a=actor,rev=1)=>createGroupFromDraft(driver,a,draftId,rev);
 const snapshot=async()=>Object.fromEntries(await Promise.all(['demand_draft','demand_survey','survey_course','audit_log'].map(async table=>[table,(await pool.query('SELECT * FROM '+qualified(table)+' ORDER BY ordinal')).rows])));
 const chartStatus=async status=>pool.query("UPDATE "+qualified('curriculum')+" SET payload=jsonb_set(payload,'{status}',to_jsonb($1::text)) WHERE id='chart-2'",[status]);
 let checks=0;
 const equal=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
 try{
  await pool.query(domainSchemaSql());created=true;
  equal((await projectDomainSnapshot(driver,s,prepareSnapshot(s).digest)).status,'committed');
  const before=await snapshot();
  for(const a of [peer,{...actor,sessionVersion:2},{userId:'export-only',sessionVersion:0},{userId:'stray-student',sessionVersion:0},{userId:'unverified-root',sessionVersion:0}])
   equal((await create(a)).status,'denied');
  equal((await create(actor,2)).status,'conflict');
  await chartStatus('archived');
  equal((await create()).status,'conflict');await chartStatus('active');
  equal(await snapshot(),before);
  failSecondChild=true;children=0;
  equal((await create()).status,'not-written');equal(children,2);equal(await snapshot(),before);
  failAudit=true;
  equal((await create()).status,'not-written');equal(await snapshot(),before);
  const contenders=await Promise.all([create(),create()]);
  equal(contenders.map(row=>row.status).sort(),['committed','conflict']);
  const winner=contenders.find(row=>row.status==='committed'),id=winner.group.id;
  equal(winner.revision,2);equal(winner.group.status,'DRAFT');equal(winner.group.surveys.length,2);
  const afterCreate=await snapshot();
  equal(afterCreate.demand_survey.length,before.demand_survey.length+2);
  equal(afterCreate.survey_course.length,before.survey_course.length+3);
  equal(afterCreate.audit_log.length,before.audit_log.length+1);
  const stored=afterCreate.demand_draft.find(row=>row.payload.id===draftId).payload;
  equal(stored.createdSurveyGroupId,id);equal(stored.revision,2);
  const ids=winner.group.surveys.map(row=>row.id);
  for(let i=0;i<ids.length;i++){
   const links=(await pool.query('SELECT course_id FROM '+qualified('survey_course')+' WHERE survey_id=$1 ORDER BY position',[ids[i]])).rows;
   equal(links.map(row=>row.course_id),s.demandMultiCohortDrafts[0].cohorts[i].courseIds);
  }
  equal((await create()).status,'conflict');
  equal(await readGroup(driver,actor,id),{status:'ready',group:winner.group,version:winner.version});
  equal((await readGroup(driver,peer,id)).status,'denied');
  const change=(version,next,a=actor)=>transitionGroup(driver,a,id,version,next);
  equal((await change(winner.version,'OPEN',peer)).status,'denied');
  equal((await change('0'.repeat(64),'OPEN')).status,'conflict');
  equal((await change(winner.version,'CLOSED')).status,'conflict');
  await chartStatus('archived');
  equal((await change(winner.version,'OPEN')).status,'conflict');await chartStatus('active');
  equal(await snapshot(),afterCreate);
  failAudit=true;equal((await change(winner.version,'OPEN')).status,'not-written');equal(await snapshot(),afterCreate);
  const opens=await Promise.all([change(winner.version,'OPEN'),change(winner.version,'OPEN')]);
  equal(opens.map(row=>row.status).sort(),['committed','conflict']);
  const opened=opens.find(row=>row.status==='committed');equal(opened.group.status,'OPEN');
  const afterOpen=await snapshot();
  equal(afterOpen.audit_log.length,afterCreate.audit_log.length+1);
  equal(afterOpen.demand_survey.filter(row=>ids.includes(row.payload.id)).map(row=>row.payload.status),['OPEN','OPEN']);
  equal(afterOpen.demand_survey.filter(row=>!ids.includes(row.payload.id)),before.demand_survey);
  equal(afterOpen.survey_course,afterCreate.survey_course);
  loseCommit=true;equal((await change(opened.version,'CLOSED')).status,'uncertain');
  const observed=await readGroup(driver,actor,id);equal(observed.status,'ready');equal(observed.group.status,'CLOSED');
  equal(observed.group.surveys.map(row=>row.status),['CLOSED','CLOSED']);
  equal((await change(opened.version,'CLOSED')).status,'conflict');
  equal((await snapshot()).audit_log.length,afterOpen.audit_log.length+1);
  await pool.query("UPDATE "+qualified('account')+" SET payload=jsonb_set(payload,'{sessionVersion}','4'::jsonb) WHERE id='manager-a'");
  equal((await readGroup(driver,actor,id)).status,'denied');
  equal((await change(observed.version,'OPEN')).status,'denied');
  const renewed={...actor,sessionVersion:4};
  equal((await readGroup(driver,renewed,id)).version,observed.version);
  await pool.query("UPDATE "+qualified('account')+" SET payload=jsonb_set(payload,'{permissions}','[]'::jsonb) WHERE id='manager-a'");
  equal((await change(observed.version,'OPEN',renewed)).status,'denied');
  equal((await readGroup(driver,renewed,id)).status,'denied');
  equal((await snapshot()).audit_log.length,afterOpen.audit_log.length+1);
  console.log(JSON.stringify({verified:true,adapter:'demand-management',checks,creation_race_winners:1,publication_race_winners:1,atomic_rollbacks:3,uncertain_commit_observed:true}));
 }finally{try{if(created)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');}finally{await pool.end();}}
});
