import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {syntheticSnapshot} from './snapshot-bridge-fixture.mjs';
import {canonicalSnapshot,prepareSnapshot,transferSnapshot,exportVerifiedBaseline} from './snapshot-bridge.ts';
import {DOMAIN_TABLES,LINK_TABLES,ALL_TABLES,qualified,domainSchemaSql} from './domain-schema.ts';
import {prepareDomainProjection,projectDomainSnapshot,verifyDomainSnapshot,exportDomainBaseline} from './domain-projection.ts';
import {READ_ROLES,SCOPED_TABLES,domainReadPolicySql} from './domain-read-policy.ts';
import {SNAPSHOT_INVENTORY} from '../../server/db/academic-reference-integrity.ts';

test('domain mapping covers explicit collections without duplicate identifiers or silent omission',()=>{
  const source=syntheticSnapshot(),digest=prepareSnapshot(source).digest;
  const p=prepareDomainProjection(source,digest);
  assert.equal(DOMAIN_TABLES.length,37);
  assert.equal(LINK_TABLES.length,6);
  assert.equal(new Set(ALL_TABLES).size,ALL_TABLES.length);
  assert.equal(new Set(DOMAIN_TABLES.map(x=>x.collection)).size,DOMAIN_TABLES.length);
  assert.deepEqual(DOMAIN_TABLES.map(x=>x.collection).sort(),Object.keys(SNAPSHOT_INVENTORY).sort());
  assert.equal(p.rows.get('academic_settings').length,1);
  assert.equal(p.rows.get('sms_settings').length,1);
  assert.equal(p.rows.get('refresh_session').length,1);
  assert.equal(p.rows.get('sms_campaign').length,1);
  assert.equal(p.rows.get('sync_job').length,1);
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
  let bridge=false,domain=false,loseCommit=false,rolesCreated=false;
  const readers=[];
  const driver={async connect(){
    const c=await pool.connect();
    return {async query(sql,values){
      const result=await c.query(sql,values?[...values]:undefined);
      if(sql==='COMMIT'&&loseCommit){loseCommit=false;throw Error('Synthetic lost response');}
      return {command:result.command,rows:result.rows,rowCount:result.rowCount};
    },release(discard){c.release(discard);}};
  }};
  const source=syntheticSnapshot();
  source.studentPlans.push({id:'historic-plan',userId:'student-a',termId:'historical',updatedAt:'2026-01-01T00:00:00Z',selectedOfferingIds:[]});
  const original=canonicalSnapshot(source),digest=prepareSnapshot(source).digest;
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
    const legacy=structuredClone(source);
    delete legacy.smsSettings;
    delete legacy.studentPlanReceipts;
    delete legacy.demandMultiCohortDrafts;
    const legacyDigest=prepareSnapshot(legacy).digest;
    assert.equal((await projectDomainSnapshot(driver,legacy,legacyDigest)).status,'committed');
    const legacyExport=await exportDomainBaseline(driver,legacyDigest);
    assert.equal(legacyExport.status,'committed');
    assert.equal(canonicalSnapshot(legacyExport.value),canonicalSnapshot(legacy));
    assert.equal(Object.hasOwn(legacyExport.value,'smsSettings'),false);
    assert.equal(Object.hasOwn(legacyExport.value,'studentPlanReceipts'),false);
    await pool.query('TRUNCATE '+ALL_TABLES.map(qualified).join(','));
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
    const exported=await exportDomainBaseline(driver,digest);
    assert.equal(exported.status,'committed');
    assert.equal(canonicalSnapshot(exported.value),original);
    // Verify the new opaque/singleton tables are also covered by parity.
    await pool.query("UPDATE darschin_domain_research.sms_settings SET payload=payload||'{\"changed\":true}'::jsonb");
    assert.equal((await exportDomainBaseline(driver,digest)).status,'not-committed');
    await pool.query("UPDATE darschin_domain_research.sms_settings SET payload=payload-'changed'");
    assert.equal(canonicalSnapshot((await exportDomainBaseline(driver,digest)).value),original);
    await rejects("INSERT INTO darschin_domain_research.academic_settings(ordinal,payload) VALUES(1,'{}')",[],'23514');
    const indexRows=(await pool.query("SELECT indexname FROM pg_indexes WHERE schemaname='darschin_domain_research'")).rows;
    for(const name of ['offering_term_campus_course','profile_cohort','survey_term_major','response_survey_account'])
      assert.ok(indexRows.some(row=>row.indexname===name));

    // Actual distinct restricted login connections, not SET ROLE on owner.
    await pool.query(READ_ROLES.map(role=>"CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD 'synthetic-domain-read-only'").join(';'));
    rolesCreated=true;
    await pool.query(domainReadPolicySql());
    await pool.query("INSERT INTO darschin_domain_research.reader_scope VALUES ('domain_student_a','student-a','term'),('domain_student_b','student-b','term')");
    let accessChecks=0;
    const expectedUsers=['student-a','student-b',null];
    for(let i=0;i<READ_ROLES.length;i++){
      const reader=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:READ_ROLES[i],password:'synthetic-domain-read-only',max:1,connectionTimeoutMillis:5000,statement_timeout:5000});
      readers.push(reader);
      const own=expectedUsers[i];
      const who=(await reader.query('SELECT current_user AS principal')).rows[0];
      assert.equal(who.principal,READ_ROLES[i]);accessChecks++;
      for(const table of SCOPED_TABLES){
        const full=(await reader.query('SELECT user_id,term_id FROM '+qualified(table))).rows;
        const expected=table==='student_plan'?(own?1:0):table==='plan_receipt'?(own==='student-a'?1:0):
          prepared.links.get(table).filter(row=>row[0]===own&&row[1]==='term').length;
        assert.equal(full.length,expected);
        assert.ok(full.every(row=>row.user_id===own&&row.term_id==='term'));
        const forbidden=(await reader.query('SELECT user_id FROM '+qualified(table)+' WHERE user_id<>$1 OR term_id<>$2',[own??'unmapped','term'])).rows;
        assert.equal(forbidden.length,0);accessChecks+=2;
      }
      for(const table of ['account','sms_settings','sms_delivery','refresh_session','sms_campaign','otp_challenge','captcha_challenge','audit_log','error_log','sync_snapshot','support_message','demand_response']){
        await assert.rejects(reader.query('SELECT * FROM '+qualified(table)),{code:'42501'});accessChecks++;
      }
      await assert.rejects(reader.query('SELECT request_hash FROM '+qualified('plan_receipt')),{code:'42501'});accessChecks++;
      await assert.rejects(reader.query('UPDATE '+qualified('student_plan')+" SET payload='{}'"),{code:'42501'});accessChecks++;
      await assert.rejects(reader.query('DELETE FROM '+qualified('reader_scope')),{code:'42501'});accessChecks++;
      await assert.rejects(reader.query('SET ROLE '+READ_ROLES[(i+1)%READ_ROLES.length]),{code:'42501'});accessChecks++;
      await reader.query("SELECT set_config('darschin.user_id','student-b',false)");
      assert.equal((await reader.query('SELECT user_id FROM '+qualified('student_plan'))).rowCount,own?1:0);accessChecks++;
    }
    // Change the scope on an already authenticated connection; the existing
    // session must no longer see its previous term or associated receipts.
    await pool.query("UPDATE darschin_domain_research.reader_scope SET term_id='historical' WHERE principal='domain_student_a'");
    assert.deepEqual((await readers[0].query('SELECT user_id,term_id FROM '+qualified('student_plan'))).rows,[{user_id:'student-a',term_id:'historical'}]);accessChecks++;
    assert.equal((await readers[0].query('SELECT user_id FROM '+qualified('plan_receipt'))).rowCount,0);accessChecks++;
    await pool.query("DELETE FROM darschin_domain_research.reader_scope WHERE principal='domain_student_a'");
    for(const table of SCOPED_TABLES){
      assert.equal((await readers[0].query('SELECT user_id FROM '+qualified(table))).rowCount,0);accessChecks++;
    }
    assert.equal((await readers[1].query('SELECT user_id FROM '+qualified('student_plan'))).rowCount,1);accessChecks++;
    assert.equal(canonicalSnapshot((await exportDomainBaseline(driver,digest)).value),original);
    assert.equal(canonicalSnapshot((await exportVerifiedBaseline(driver,digest)).value),original);
    assert.equal(canonicalSnapshot(source),original);
    console.log(JSON.stringify({verified:true,...verified.value,rollback_injections:4,constraint_rejections:6,semantic_tampering_rejected:3,restricted_logins:3,access_checks:accessChecks,ambiguous_commit_reconciled:true}));
  }finally{
    try{
      await Promise.all(readers.map(reader=>reader.end()));
      if(domain)await pool.query('DROP SCHEMA darschin_domain_research CASCADE');
      if(bridge)await pool.query('DROP SCHEMA darschin_snapshot_research CASCADE');
      if(rolesCreated)await pool.query('DROP ROLE '+READ_ROLES.join(','));
    }finally{await pool.end();}
  }
});
