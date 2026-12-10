import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';

// Research only: no application DB, environment configuration or real identities.
function connect(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;');
  return db;
}
function initialize(file) {
  const db = connect(file);
  try {
    assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal');
    db.exec(`CREATE TABLE plans(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision >= 0), payload TEXT NOT NULL);
      CREATE TABLE audit(id TEXT PRIMARY KEY NOT NULL, plan_id INTEGER NOT NULL REFERENCES plans(id),
        revision INTEGER NOT NULL CHECK(revision > 0), UNIQUE(plan_id, revision));
      INSERT INTO plans VALUES (1, 0, 'initial');`);
  } finally { db.close(); }
}
function commit(db, expected, payload, eventId) {
  // BEGIN failures are infrastructure errors, never reported as stale revisions.
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db.prepare('UPDATE plans SET revision = revision + 1, payload = ? WHERE id = 1 AND revision = ?').run(payload, expected);
    if (result.changes === 0) {
      db.exec('ROLLBACK');
      return { status: 'conflict' };
    }
    db.prepare('INSERT INTO audit VALUES (?, 1, ?)').run(eventId, expected + 1);
    db.exec('COMMIT');
    return { status: 'committed', revision: expected + 1 };
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* Preserve original failure. */ }
    throw error;
  }
}
function state(db) {
  return { plan: { ...db.prepare('SELECT revision, payload FROM plans WHERE id=1').get() },
    audit: db.prepare('SELECT id, revision FROM audit ORDER BY revision').all().map(row => ({ ...row })) };
}
async function isolated(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-atomicity-'));
  try {
    const file = path.join(dir, 'synthetic.sqlite');
    initialize(file);
    await run(file);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function raceWorker(file, barrier, eventId) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { file, barrier, eventId } });
    let result;
    worker.on('message', value => { result = value; });
    worker.on('error', reject);
    worker.on('exit', code => {
      if (code !== 0 || !result) reject(new Error('Writer failed or did not report a result'));
      else resolve(result);
    });
  });
}
if (!isMainThread) {
  const { file, barrier, eventId } = workerData;
  const db = connect(file);
  try {
    const expected = db.prepare('SELECT revision FROM plans WHERE id=1').get().revision;
    const gate = new Int32Array(barrier);
    Atomics.add(gate, 0, 1);
    Atomics.notify(gate, 0);
    const deadline = Date.now() + 5000;
    while (Atomics.load(gate, 0) < 2) {
      if (Date.now() >= deadline) throw new Error('Writer synchronization timed out');
      Atomics.wait(gate, 0, 1, 100);
    }
    parentPort.postMessage({ eventId, expected, ...commit(db, expected, eventId, eventId) });
  } finally { db.close(); }
} else {
  test('plan and audit commit together and survive reopening', () => isolated(file => {
    let db = connect(file);
    try { assert.deepEqual(commit(db, 0, 'updated', 'event-1'), { status: 'committed', revision: 1 }); }
    finally { db.close(); }
    db = connect(file);
    try {
      assert.deepEqual(state(db), { plan: { revision: 1, payload: 'updated' }, audit: [{ id: 'event-1', revision: 1 }] });
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    } finally { db.close(); }
  }));
  test('stale writer cannot overwrite or append audit', () => isolated(file => {
    const db = connect(file);
    try {
      commit(db, 0, 'first', 'event-1');
      const before = state(db);
      assert.deepEqual(commit(db, 0, 'stale', 'event-2'), { status: 'conflict' });
      assert.deepEqual(state(db), before);
      assert.deepEqual(commit(db, 1, 'fresh', 'event-3'), { status: 'committed', revision: 2 });
    } finally { db.close(); }
  }));
  test('audit constraint failure rolls back the plan update', () => isolated(file => {
    const db = connect(file);
    try {
      commit(db, 0, 'first', 'duplicate');
      const before = state(db);
      assert.throws(() => commit(db, 1, 'must-not-persist', 'duplicate'), /UNIQUE constraint failed/);
      assert.deepEqual(state(db), before);
      assert.deepEqual(commit(db, 1, 'recovered', 'new-event'), { status: 'committed', revision: 2 });
    } finally { db.close(); }
  }));
  test('two simultaneous writers of the same revision cannot lose updates (20 isolated races)', async () => {
    for (let i = 0; i < 20; i++) await isolated(async file => {
      const barrier = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT);
      const settled = await Promise.allSettled([raceWorker(file, barrier, 'writer-a'), raceWorker(file, barrier, 'writer-b')]);
      for (const result of settled) if (result.status === 'rejected') throw result.reason;
      const results = settled.map(result => result.value);
      assert.deepEqual(results.map(r => r.expected), [0, 0]);
      assert.deepEqual(results.map(r => r.status).sort(), ['committed', 'conflict']);
      const winner = results.find(r => r.status === 'committed');
      const db = connect(file);
      try {
        assert.deepEqual(state(db), { plan: { revision: 1, payload: winner.eventId }, audit: [{ id: winner.eventId, revision: 1 }] });
      } finally { db.close(); }
    });
  });
}
