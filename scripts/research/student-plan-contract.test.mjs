import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryPlanStore } from './student-plan-contract.ts';
const plan = () => ({ selectedOfferingIds: ['group-1'], wishlistCourseIds: ['course-1'], journeyStep: 2 });
const cmd = (operationId = 'op-1', expectedRevision = 0) => ({ operationId, expectedRevision, plan: plan() });
const scoped = () => new MemoryPlanStore().forAuthorizedScope({ userId: 'student-a', termId: 'term-a' });
test('read is non-mutating and first commit returns a receipt', async () => {
  const s = scoped();
  assert.equal(await s.read(), null);
  assert.equal(await s.receipt('op-1'), null);
  assert.deepEqual(await s.commit(cmd()), { status: 'committed', receipt: { operationId: 'op-1', revision: 1 } });
  assert.deepEqual(await s.read(), { revision: 1, plan: plan() });
});
test('stale writer cannot overwrite or create a receipt', async () => {
  const s = scoped();
  await s.commit(cmd());
  assert.deepEqual(await s.commit(cmd('op-2')), { status: 'conflict' });
  assert.equal(await s.receipt('op-2'), null);
  assert.deepEqual(await s.read(), { revision: 1, plan: plan() });
});
test('lost response can be reconciled, retry returns original receipt even after later commits', async () => {
  const s = scoped();
  const original = await s.commit(cmd());
  await s.commit(cmd('op-2', 1));
  assert.deepEqual(await s.receipt('op-1'), original.receipt);
  assert.deepEqual(await s.commit(cmd()), original);
  assert.equal((await s.read()).revision, 2);
});
test('reusing operation identity for changed content or revision fails', async () => {
  const s = scoped();
  await s.commit(cmd());
  assert.deepEqual(await s.commit({ ...cmd(), plan: { ...plan(), journeyStep: 3 } }), { status: 'operation-mismatch' });
  assert.deepEqual(await s.commit(cmd('op-1', 1)), { status: 'operation-mismatch' });
  assert.equal((await s.read()).revision, 1);
});
test('same receipt identity is isolated by account and term, including delimiter collisions', async () => {
  const db = new MemoryPlanStore();
  const a = db.forAuthorizedScope({ userId: 'a-b', termId: 'c' });
  const b = db.forAuthorizedScope({ userId: 'a', termId: 'b-c' });
  const c = db.forAuthorizedScope({ userId: 'a-b', termId: 'd' });
  await a.commit(cmd());
  for (const other of [b, c]) {
    assert.equal(await other.read(), null);
    assert.equal(await other.receipt('op-1'), null);
    assert.equal((await other.commit(cmd())).status, 'committed');
  }
});
test('input, returned receipt and read snapshot cannot mutate stored state', async () => {
  const s = scoped();
  const input = cmd();
  const outcome = await s.commit(input);
  input.plan.selectedOfferingIds.push('unexpected');
  outcome.receipt.revision = 100;
  const snapshot = await s.read();
  snapshot.plan.wishlistCourseIds.push('unexpected');
  assert.deepEqual(await s.read(), { revision: 1, plan: plan() });
  assert.equal((await s.receipt('op-1')).revision, 1);
});
test('competing commands at the same revision have only one winner in the memory oracle', async () => {
  const s = scoped();
  const outcomes = await Promise.all([s.commit(cmd()), s.commit(cmd('op-2'))]);
  assert.deepEqual(outcomes.map(x => x.status).sort(), ['committed', 'conflict']);
  assert.equal((await s.read()).revision, 1);
});
test('invalid operation metadata fails without creating state', async () => {
  const s = scoped();
  for (const revision of [-1, 0.5, Infinity, NaN]) await assert.rejects(s.commit(cmd('op', revision)), TypeError);
  await assert.rejects(s.commit(cmd(' ')), TypeError);
  assert.equal(await s.read(), null);
});
