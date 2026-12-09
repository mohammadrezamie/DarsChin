// Opt-in synthetic experiment; never connect to the application or its data directory.
// Run with Node 22.13+: node --experimental-strip-types scripts/benchmark-persistence.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { writeDurableJson } from '../server/db/durable-json.ts';

const warmup = 5, samples = 40;
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(3));
};
const summarize = times => ({ p50Ms: percentile(times, .5), p95Ms: percentile(times, .95) });
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-persistence-bench-'));
const results = [];
try {
  for (const count of [100, 1000, 10000]) {
    const dir = fs.mkdtempSync(path.join(root, 'case-'));
    const jsonFile = path.join(dir, 'snapshot.json');
    const sqliteFile = path.join(dir, 'candidate.sqlite');
    const state = { studentPlans: Array.from({ length: count }, (_, i) => ({
      userId: `synthetic-${i}`, termId: 'synthetic-term', selectedOfferingIds: ['a', 'b'],
      wishlistCourseIds: ['c', 'd'], coursePriorities: ['c', 'd'], revision: 0,
    })), auditLogs: [] };
    const db = new DatabaseSync(sqliteFile);
    try {
      assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal');
      db.exec('PRAGMA synchronous=FULL; CREATE TABLE plans(user_id TEXT, term_id TEXT, payload TEXT NOT NULL, PRIMARY KEY(user_id,term_id)); CREATE TABLE audit(id INTEGER PRIMARY KEY,payload TEXT NOT NULL);');
      const insert = db.prepare('INSERT INTO plans VALUES (?,?,?)');
      db.exec('BEGIN');
      for (const row of state.studentPlans) insert.run(row.userId, row.termId, JSON.stringify(row));
      db.exec('COMMIT');
      writeDurableJson(jsonFile, state);
      const update = db.prepare('UPDATE plans SET payload=? WHERE user_id=? AND term_id=?');
      const audit = db.prepare('INSERT INTO audit VALUES (?,?)');
      const jsonTimes = [], sqliteTimes = [];
      for (let i = 0; i < warmup + samples; i++) {
        const index = i % count;
        const plan = { ...state.studentPlans[index], revision: i + 1 };
        const event = { id: i + 1, userId: plan.userId, revision: plan.revision };
        const jsonWrite = () => {
          const start = performance.now();
          state.studentPlans[index] = plan;
          state.auditLogs.push(event);
          writeDurableJson(jsonFile, state);
          return performance.now() - start;
        };
        const sqlWrite = () => {
          const start = performance.now();
          db.exec('BEGIN IMMEDIATE');
          try {
            assert.equal(update.run(JSON.stringify(plan), plan.userId, plan.termId).changes, 1);
            audit.run(event.id, JSON.stringify(event));
            db.exec('COMMIT');
          } catch (error) { db.exec('ROLLBACK'); throw error; }
          return performance.now() - start;
        };
        // Alternate ordering to reduce a systematic first-writer bias.
        let j, s;
        if (i % 2 === 0) { j = jsonWrite(); s = sqlWrite(); }
        else { s = sqlWrite(); j = jsonWrite(); }
        if (i >= warmup) { jsonTimes.push(j); sqliteTimes.push(s); }
      }
      const persisted = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
      assert.deepEqual(persisted, state);
      assert.equal(db.prepare('SELECT count(*) AS n FROM plans').get().n, count);
      const read = db.prepare('SELECT payload FROM plans WHERE user_id=? AND term_id=?');
      for (const row of state.studentPlans) assert.deepEqual(JSON.parse(read.get(row.userId, row.termId).payload), row);
      assert.deepEqual(db.prepare('SELECT payload FROM audit ORDER BY id').all().map(row => JSON.parse(row.payload)), state.auditLogs);
      results.push({ plans: count, snapshotBytes: fs.statSync(jsonFile).size, json: summarize(jsonTimes), sqlite: summarize(sqliteTimes), finalStateVerified: true });
    } finally { db.close(); }
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, warmup, samples, results }, null, 2));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
