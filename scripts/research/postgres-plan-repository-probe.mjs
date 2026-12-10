// Exact TypeScript repository exercised through real node-postgres connections.
// Never accepts an application DSN or reads real student data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PostgresStudentPlanRepository } from '../../server/db/postgres-student-plan-repository.ts';
import { runPostgresTransaction } from '../../server/db/postgres-transaction.ts';
const driverRoot = process.env.DARSCHIN_RESEARCH_DRIVER_ROOT;
assert.ok(driverRoot, 'Set isolated research driver path');
const { Pool } = createRequire(path.join(driverRoot, 'package.json'))('pg');
const pool = new Pool({ host: '127.0.0.1', port: 55432, database: 'darschin_research',
  user: 'research', password: 'synthetic-research-only', max: 8,
  connectionTimeoutMillis: 5000, statement_timeout: 10000 });
let simulateLostCommit = false;
let connections = 0;
const driver = {
  async connect() {
    const client = await pool.connect();
    connections++;
    return {
      async query(statement, values) {
        const result = await client.query(statement, values ? [...values] : undefined);
        if (statement === 'COMMIT' && simulateLostCommit) {
          simulateLostCommit = false;
          // Actual successful COMMIT, simulated lost application response.
          throw Error('synthetic response loss after actual commit');
        }
        return { command: result.command, rows: result.rows, rowCount: result.rowCount };
      },
      release(discard) { client.release(discard); },
    };
  },
};
let validations = 0;
const repository = new PostgresStudentPlanRepository(driver, async (tx, actor, plan) => {
  validations++;
  const allowed = await tx.query(
    'SELECT group_id FROM darschin_plan_research.allowed_group WHERE user_id=$1 AND term_id=$2 FOR SHARE',
    [actor.userId, actor.termId]);
  return plan.selectedOfferingIds.every(id => allowed.rows.some(row => row.group_id === id));
});
const a = { userId: 'student-a', termId: 'term-a', sessionVersion: 0 };
const b = { userId: 'student-b', termId: 'term-a', sessionVersion: 0 };
const next = { ...a, termId: 'term-b' };
const plan = (actor, selectedOfferingIds = ['g1']) => ({
  id: 'synthetic:' + actor.userId + ':' + actor.termId, userId: actor.userId,
  termId: actor.termId, selectedOfferingIds, updatedAt: '2026-01-01T00:00:00.000Z',
  coursePriorities: { c2: 2, c1: 1 }, offeringPriorities: { c1: ['g1', 'g2'] },
});
const cmd = (actor, operationId, expectedRevision, payload = plan(actor)) => ({ operationId, expectedRevision, plan: payload });
const committed = (operationId, revision) => ({ status: 'committed', receipt: { operationId, revision } });
let created = false;
try {
  const settings = await pool.query("SELECT current_setting('fsync') AS fsync, current_setting('synchronous_commit') AS synchronous_commit, current_setting('full_page_writes') AS full_page_writes");
  assert.deepEqual(settings.rows[0], { fsync: 'on', synchronous_commit: 'on', full_page_writes: 'on' });
  await pool.query(fs.readFileSync(new URL('./postgres-plan-schema.sql', import.meta.url), 'utf8'));
  created = true;
  await pool.query("INSERT INTO darschin_plan_research.actor VALUES ('student-a','term-a',0,true),('student-b','term-a',0,true)");
  await pool.query("INSERT INTO darschin_plan_research.allowed_group VALUES ('student-a','term-a','g1'),('student-a','term-a','g2'),('student-a','term-b','g1'),('student-b','term-a','g1')");
  assert.deepEqual(await repository.read(a), { status: 'missing' });
  assert.deepEqual(await repository.receipt(a, 'op1'), { status: 'missing' });
  assert.deepEqual(await repository.read(next), { status: 'denied' });
  assert.deepEqual(await repository.commit({ ...a, userId: 'unknown' }, cmd({ ...a, userId: 'unknown' }, 'x', 0)), { status: 'denied' });
  assert.deepEqual(await repository.commit(a, cmd(b, 'foreign', 0)), { status: 'invalid' });
  assert.deepEqual(await repository.commit(a, cmd(a, 'bad-group', 0, plan(a, ['foreign']))), { status: 'denied' });
  assert.deepEqual(await repository.commit(a, cmd(a, 'stale', 1)), { status: 'conflict' });
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM darschin_plan_research.plan')).rows[0].count, 0);
  const first = cmd(a, 'op1', 0);
  assert.deepEqual(await repository.commit(a, first), committed('op1', 1));
  assert.deepEqual(await repository.commit(b, cmd(b, 'op1', 0)), committed('op1', 1));
  const beforeReplay = validations;
  assert.deepEqual(await repository.commit(a, { ...first, plan: { ...first.plan, coursePriorities: { c1: 1, c2: 2 } } }), committed('op1', 1));
  assert.equal(validations, beforeReplay);
  assert.deepEqual(await repository.commit(a, { ...first, plan: { ...first.plan, offeringPriorities: { c1: ['g2', 'g1'] } } }), { status: 'operation-mismatch' });
  assert.deepEqual(await repository.commit(a, { ...first, plan: { ...first.plan, wishlistCourseIds: [] } }), { status: 'operation-mismatch' });
  assert.deepEqual(await repository.commit(a, cmd(a, 'identity-change', 1, { ...plan(a), id: 'other-id' })), { status: 'invalid' });
  assert.deepEqual(await repository.read(a), { status: 'found', value: { revision: 1, plan: first.plan } });
  // Constraint failure after plan+receipt insert must roll both back.
  await pool.query("ALTER TABLE darschin_plan_research.audit ADD CHECK(operation_id <> 'injected')");
  assert.deepEqual(await repository.commit(a, cmd(a, 'injected', 1, plan(a, ['g2']))), { status: 'not-committed' });
  assert.deepEqual(await repository.receipt(a, 'injected'), { status: 'missing' });
  assert.deepEqual(await repository.read(a), { status: 'found', value: { revision: 1, plan: first.plan } });
  simulateLostCommit = true;
  const lost = cmd(a, 'lost', 1, { ...plan(a, ['g2']), coursePriorities: ['c2','c1'], journeyStep: 0, wishlistCourseIds: [] });
  const countBefore = connections;
  assert.deepEqual(await repository.commit(a, lost), { status: 'uncertain' });
  assert.equal(connections, countBefore + 1);
  assert.deepEqual(await repository.receipt(a, 'lost'), { status: 'found', value: { operationId: 'lost', revision: 2 } });
  assert.deepEqual(await repository.commit(a, lost), committed('lost', 2));
  assert.deepEqual(await repository.commit(a, first), committed('op1', 1));
  assert.deepEqual(await repository.read(a), { status: 'found', value: { revision: 2, plan: lost.plan } });
  for (let revision = 2; revision < 14; revision++) {
    const attempts = await Promise.all([
      repository.commit(a, cmd(a, 'race-a-' + revision, revision, plan(a, ['g1']))),
      repository.commit(a, cmd(a, 'race-b-' + revision, revision, plan(a, ['g2']))),
    ]);
    assert.deepEqual(attempts.map(x => x.status).sort(), ['committed', 'conflict']);
  }
  const same = cmd(a, 'same-replay', 14);
  assert.deepEqual(await Promise.all([repository.commit(a, same), repository.commit(a, same)]), [committed('same-replay',15), committed('same-replay',15)]);
  await pool.query("UPDATE darschin_plan_research.actor SET session_version=1 WHERE user_id='student-a'");
  assert.deepEqual(await repository.receipt(a, 'op1'), { status: 'denied' });
  assert.deepEqual(await repository.commit(a, first), { status: 'denied' });
  const renewed = { ...a, sessionVersion: 1 };
  assert.deepEqual(await repository.commit(renewed, first), committed('op1', 1));
  await pool.query("UPDATE darschin_plan_research.actor SET active=false WHERE user_id='student-a'");
  assert.deepEqual(await repository.read(renewed), { status: 'denied' });
  assert.deepEqual(await repository.commit(renewed, first), { status: 'denied' });
  await pool.query("UPDATE darschin_plan_research.actor SET active=true, term_id='term-b' WHERE user_id='student-a'");
  assert.deepEqual(await repository.receipt(renewed, 'op1'), { status: 'denied' });
  const activeNext = { ...next, sessionVersion: 1 };
  assert.deepEqual(await repository.read(activeNext), { status: 'missing' });
  assert.deepEqual(await repository.commit(activeNext, cmd(activeNext, 'op1', 0)), committed('op1', 1));
  assert.deepEqual(await repository.read(b), { status: 'found', value: { revision: 1, plan: plan(b) } });
  const caught = await runPostgresTransaction(driver, async tx => {
    try { await tx.query('SELECT 1/0'); } catch { /* Deliberately caught. */ }
    return 1;
  });
  assert.deepEqual(caught, { status: 'not-committed' });
  const states = await pool.query('SELECT user_id,term_id,revision FROM darschin_plan_research.plan ORDER BY user_id,term_id');
  assert.deepEqual(states.rows, [
    {user_id:'student-a',term_id:'term-a',revision:15},
    {user_id:'student-a',term_id:'term-b',revision:1},
    {user_id:'student-b',term_id:'term-a',revision:1},
  ]);
  const receipts = await pool.query('SELECT user_id,term_id,revision,operation_id FROM darschin_plan_research.receipt ORDER BY user_id,term_id,revision');
  const audit = await pool.query('SELECT user_id,term_id,revision,operation_id FROM darschin_plan_research.audit ORDER BY user_id,term_id,revision');
  assert.deepEqual(receipts.rows,audit.rows);
  assert.equal(receipts.rowCount,17);
  assert.deepEqual(receipts.rows.filter(row=>row.user_id==='student-a'&&row.term_id==='term-a').map(row=>row.revision),Array.from({length:15},(_,i)=>i+1));
  assert.equal(receipts.rows.filter(row=>row.operation_id==='lost').length,1);
  assert.equal(receipts.rows.filter(row=>row.operation_id==='same-replay').length,1);
  console.log(JSON.stringify({engine:'postgres',adapter:'typescript-node-postgres',verified:true,committed_revisions:17,competing_writer_races:12,simulated_lost_commit_reconciled:true}));
} finally {
  try { if (created) await pool.query('DROP SCHEMA darschin_plan_research CASCADE'); }
  finally { await pool.end(); }
}
