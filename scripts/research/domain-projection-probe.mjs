import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {syntheticSnapshot} from './snapshot-bridge-fixture.mjs';
import {canonicalSnapshot,prepareSnapshot,transferSnapshot,exportVerifiedBaseline} from './snapshot-bridge.ts';
import {DOMAIN_TABLES,LINK_TABLES,ALL_TABLES,qualified,domainSchemaSql} from './domain-schema.ts';
import {prepareDomainProjection,projectDomainSnapshot,verifyDomainSnapshot} from './domain-projection.ts';
import {SNAPSHOT_INVENTORY} from '../../server/db/academic-reference-integrity.ts';

test('domain mapping covers explicit collections without duplicate identifiers or silent omission',()=>{
  const source=syntheticSnapshot(),digest=prepareSnapshot(source).digest;
  const p=prepareDomainProjection(source,digest);
  assert.equal(DOMAIN_TABLES.length,24);
  assert.equal(LINK_TABLES.length,6);
  assert.equal(new Set(ALL_TABLES).size,ALL_TABLES.length);
  assert.equal(new Set(DOMAIN_TABLES.map(x=>x.collection)).size,DOMAIN_TABLES.length);
  assert.ok(DOMAIN_TABLES.every(x=>Object.hasOwn(SNAPSHOT_INVENTORY,x.collection)));
  assert.equal(p.rows.get('student_plan').length,2);
  assert.deepEqual(p.links.get('plan_fallback').map(x=>x.at(-1)),['g2','g1']);
  assert.deepEqual(p.links.get('plan_priority').map(x=>x.slice(-2)),[['legacy',1],['ordered',null]]);
  assert.throws(()=>prepareDomainProjection(source,'0'.repeat(64)));
  const absent=structuredClone(source);delete absent.studentPlanReceipts;
  assert.equal(prepareDomainProjection(absent,prepareSnapshot(absent).digest).present.find(x=>x.name==='studentPlanReceipts').present,false);
});

test('verified envelope projects to real PostgreSQL domain tables, constraints and exact parity',async()=>{
  const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;
  assert.ok(root);
  const {Pool}=createRequire(join(root,'package.json'))('pg');
  const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:4,connectionTimeoutMillis:5000,statement_timeout:20000});
  let bridge=false,domain=false,loseCommit=false;
  const driver={async connect(){
    const c=await pool.connect();
    return {async query(sql,values){
      const result=await c.query(sql,values?[...values]:undefined);
      if(sql==='COMMIT'&&loseCommit){loseCommit=false;throw Error('Synthetic lost response');}
      return {command:result.command,rows:result.rows,rowCount:result.rowCount};
    },release(discard){c.release(discard);}};
  }};
  const source=syntheticSnapshot(),original=canonicalSnapshot(source),digest=prepareSnapshot(source).digest;
  const prepared=prepareDomainProjection(source,digest);
  const total=[...prepared.rows.values(),...prepared.links.values()].reduce((s,v)=>s+v.length,0);
  const empty=async()=>{for(const t of ALL_TABLES)assert.equal((await pool.query('SELECT count(*)::int AS n FROM '+qualified(t))).rows[0].n,0);};
  const rejects=async(sql,values,code)=>{try{await pool.query(sql,values);assert.fail('constraint accepted invalid change');}catch(e){assert.equal(e.code,code);}};
  try{
    await pool.query(readFileSync(new URL('./snapshot-bridge-schema.sql',import.meta.url),'utf8'));bridge=true;
    await pool.query(domainSchemaSql());domain=true;
    const imported=await transferSnapshot(driver,source);assert.equal(imported.status,'committed');
    const baseline=await exportVerifiedBaseline(driver,digest);assert.equal(baseline.status,'committed');
    assert.equal(canonicalSnapshot(baseline.value),original);
    assert.deepEqual(await projectDomainSnapshot(driver,baseline.value,'0'.repeat(64)),{status:'review-needed'});
    await empty();
    for(const n of [1,Math.floor(total/2),total]){
      assert.equal((await projectDomainSnapshot(driver,baseline.value,digest,n)).status,'not-committed');
      await empty();
    }
    // A reference accepted by conservative preflight must still be rejected
    // by the stronger relational requirement: a response needs a survey.
    const orphan=structuredClone(source);delete orphan.demandResponses[0].surveyId;
    const orphanDigest=prepareSnapshot(orphan).digest;
    assert.equal((await projectDomainSnapshot(driver,orphan,orphanDigest)).status,'not-committed');
    await empty();
    loseCommit=true;
    assert.equal((await projectDomainSnapshot(driver,baseline.value,digest)).status,'uncertain');
    const verified=await verifyDomainSnapshot(driver,baseline.value,digest);
    assert.equal(verified.status,'committed');
    assert.equal(verified.value.domainRows+verified.value.linkRows,total);
    assert.equal((await projectDomainSnapshot(driver,baseline.value,digest)).status,'not-committed');
    // Real FK and generated-column enforcement, not a mock.
    await rejects("DELETE FROM darschin_domain_research.course WHERE id='course'",[],'23503');
    await rejects("UPDATE darschin_domain_research.plan_selection SET term_id='historical' WHERE ordinal=0",[],'23503');
    await rejects("UPDATE darschin_domain_research.plan_fallback SET course_id='prior' WHERE ordinal=0",[],'23503');
    await rejects("UPDATE darschin_domain_research.plan_receipt SET payload=payload||'{\"operationId\":\"bad\"}'::jsonb",[],'23514');
    await rejects("UPDATE darschin_domain_research.student_plan SET payload=payload||'{\"userId\":\"student-a\"}'::jsonb WHERE id='new-plan'",[],'23505');
    // Existing valid FK references can still change semantic meaning. The
    // independent source-based parity check must catch such drift.
    await pool.query("UPDATE darschin_domain_research.plan_selection SET offering_id='g1' WHERE ordinal=0");
    assert.equal((await verifyDomainSnapshot(driver,source,digest)).status,'not-committed');
    await pool.query("UPDATE darschin_domain_research.plan_selection SET offering_id='g2' WHERE ordinal=0");
    await pool.query("UPDATE darschin_domain_research.account SET payload=payload||'{\"changed\":true}'::jsonb WHERE id='student-a'");
    assert.equal((await verifyDomainSnapshot(driver,source,digest)).status,'not-committed');
    await pool.query("UPDATE darschin_domain_research.account SET payload=payload-'changed' WHERE id='student-a'");
    assert.deepEqual(await verifyDomainSnapshot(driver,source,digest),verified);
    assert.equal(canonicalSnapshot((await exportVerifiedBaseline(driver,digest)).value),original);
    assert.equal(canonicalSnapshot(source),original);
    console.log(JSON.stringify({verified:true,...verified.value,rollback_injections:4,constraint_rejections:5,semantic_tampering_rejected:2,ambiguous_commit_reconciled:true}));
  }finally{
    try{if(domain)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');if(bridge)await pool.query('DROP SCHEMA darschin_snapshot_research CASCADE');}
    finally{await pool.end();}
  }
});
