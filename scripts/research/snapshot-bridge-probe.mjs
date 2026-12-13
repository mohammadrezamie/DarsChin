import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { canonicalSnapshot,prepareSnapshot,transferSnapshot,exportVerifiedBaseline } from './snapshot-bridge.ts';
import { syntheticSnapshot } from './snapshot-bridge-fixture.mjs';

test('canonical transfer preserves meaning, order, null and absence',()=>{
  const source=syntheticSnapshot();
  const baseline=prepareSnapshot(source);
  const reordered=Object.fromEntries(Object.entries(source).reverse());
  assert.equal(prepareSnapshot(reordered).digest,baseline.digest);
  const changed=structuredClone(source);changed.studentPlans[0].offeringPriorities.course.reverse();
  assert.notEqual(prepareSnapshot(changed).digest,baseline.digest);
  const missing=structuredClone(source);delete missing.demandMultiCohortDrafts;
  assert.notEqual(prepareSnapshot(missing).digest,baseline.digest);
  assert.equal(prepareSnapshot(missing).manifest.find(x=>x.name==='demandMultiCohortDrafts').kind,'absent');
  assert.equal(canonicalSnapshot({a:null}), '{"a":null}');
  for(const bad of [NaN,Infinity,Number.MAX_SAFE_INTEGER+1,undefined,new Date(),[,,1]]){
    assert.throws(()=>canonicalSnapshot(bad));
  }
  const cycle={};cycle.cycle=cycle;assert.throws(()=>canonicalSnapshot(cycle));
});

test('bad sources are refused before any connection',async()=>{
  let connects=0;
  const pool={connect:async()=>{connects++;throw Error('unexpected connection');}};
  for(const mutate of [
    x=>x.users.push(x.users[0]),
    x=>x.studentPlans[0].termId='missing',
    x=>x.unclassified=[],
    x=>x.studentPlanReceipts[0].requestHash='invalid',
    x=>x.refreshSessions[0].digest='invalid',
    x=>x.refreshSessions.push({...x.refreshSessions[0]}),
    x=>x.studentPlans[0].journeyStep=7,
  ]){
    const source=syntheticSnapshot();mutate(source);
    assert.deepEqual(await transferSnapshot(pool,source),{status:'review-needed'});
  }
  assert.equal(connects,0);
});

test('real PostgreSQL whole-snapshot transfer, atomicity and verified export',async()=>{
  const root=process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;
  assert.ok(root,'Isolated driver required');
  const {Pool}=createRequire(join(root,'package.json'))('pg');
  const pool=new Pool({host:'127.0.0.1',port:55432,database:'darschin_research',user:'research',password:'synthetic-research-only',max:4,connectionTimeoutMillis:5000,statement_timeout:20000});
  let created=false,loseCommit=false;
  const driver={async connect(){
    const client=await pool.connect();
    return {async query(sql,values){
      const result=await client.query(sql,values?[...values]:undefined);
      if(sql==='COMMIT'&&loseCommit){loseCommit=false;throw Error('Synthetic lost commit response');}
      return {command:result.command,rows:result.rows,rowCount:result.rowCount};
    },release(discard){client.release(discard);}};
  }};
  const source=syntheticSnapshot(),original=canonicalSnapshot(source);
  const baseline=prepareSnapshot(source);
  const counts=async()=> (await pool.query('SELECT (SELECT count(*)::int FROM darschin_snapshot_research.baseline) AS baseline,(SELECT count(*)::int FROM darschin_snapshot_research.collection) AS collections,(SELECT count(*)::int FROM darschin_snapshot_research.item) AS rows')).rows[0];
  try{
    const durability=(await pool.query("SELECT current_setting('fsync') AS fsync,current_setting('synchronous_commit') AS synchronous_commit,current_setting('full_page_writes') AS full_page_writes")).rows[0];
    assert.deepEqual(durability,{fsync:'on',synchronous_commit:'on',full_page_writes:'on'});
    await pool.query(readFileSync(new URL('./snapshot-bridge-schema.sql',import.meta.url),'utf8'));created=true;
    for(const n of [1,Math.floor(baseline.rows.length/2),baseline.rows.length]){
      assert.equal((await transferSnapshot(driver,source,n)).status,'not-committed');
      assert.deepEqual(await counts(),{baseline:0,collections:0,rows:0});
    }
    const invalidJsonb=structuredClone(source);invalidJsonb.users[0].name='synthetic'+String.fromCharCode(0);
    assert.equal((await transferSnapshot(driver,invalidJsonb)).status,'not-committed');
    assert.deepEqual(await counts(),{baseline:0,collections:0,rows:0});
    loseCommit=true;
    assert.equal((await transferSnapshot(driver,source)).status,'uncertain');
    const observed=await exportVerifiedBaseline(driver,baseline.digest);
    assert.equal(observed.status,'committed');
    assert.equal(canonicalSnapshot(observed.value),original);
    assert.deepEqual(await counts(),{baseline:1,collections:baseline.manifest.length,rows:baseline.rows.length});
    assert.equal((await transferSnapshot(driver,source)).status,'not-committed');
    assert.equal((await exportVerifiedBaseline(driver,'0'.repeat(64))).status,'not-committed');

    // Alter payload with same row count; the independent source digest rejects it.
    await pool.query("UPDATE darschin_snapshot_research.item SET payload=payload||'{\"unexpected\":true}'::jsonb WHERE name='users' AND ordinal=0");
    assert.equal((await exportVerifiedBaseline(driver,baseline.digest)).status,'not-committed');
    await pool.query('UPDATE darschin_snapshot_research.item SET payload=$1::jsonb WHERE name=$2 AND ordinal=0',[canonicalSnapshot(source.users[0]),'users']);
    assert.equal((await exportVerifiedBaseline(driver,baseline.digest)).status,'committed');
    await pool.query("UPDATE darschin_snapshot_research.item SET ordinal=99 WHERE name='users' AND ordinal=0");
    assert.equal((await exportVerifiedBaseline(driver,baseline.digest)).status,'not-committed');
    await pool.query("UPDATE darschin_snapshot_research.item SET ordinal=0 WHERE name='users' AND ordinal=99");
    assert.equal(canonicalSnapshot((await exportVerifiedBaseline(driver,baseline.digest)).value),original);
    assert.equal(canonicalSnapshot(source),original);

    // Empty optional collection vs absent collection survive the complete path.
    await pool.query('TRUNCATE darschin_snapshot_research.item,darschin_snapshot_research.collection,darschin_snapshot_research.baseline');
    const legacy=structuredClone(source);delete legacy.smsSettings;delete legacy.demandMultiCohortDrafts;
    const committed=await transferSnapshot(driver,legacy);
    assert.equal(committed.status,'committed');
    const exported=await exportVerifiedBaseline(driver,committed.value.digest);
    assert.equal(exported.status,'committed');
    assert.equal(canonicalSnapshot(exported.value),canonicalSnapshot(legacy));
    assert.equal(Object.hasOwn(exported.value,'smsSettings'),false);
    assert.equal(Object.hasOwn(exported.value,'demandMultiCohortDrafts'),false);
    console.log(JSON.stringify({verified:true,collections:baseline.manifest.length,rows:baseline.rows.length,rollback_injections:4,changed_target_rejected:true,ambiguous_commit_reconciled:true}));
  }finally{try{if(created)await pool.query('DROP SCHEMA darschin_snapshot_research CASCADE');}finally{await pool.end();}}
});
