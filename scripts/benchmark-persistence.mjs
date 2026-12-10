// Run with Node 22.13+ (experimental SQLite/type stripping in Node 22).
// node --experimental-strip-types scripts/benchmark-persistence.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { writeDurableJson } from '../server/db/durable-json.ts';

const warmup = 5;
const repetitions = 40;
const sizes = [100, 1000, 10000];
const payload = 'x'.repeat(256);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-persistence-'));
const results = [];
const percentile = (samples, p) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(3));
};
const summarize = samples => ({ p50: percentile(samples, .50), p95: percentile(samples, .95), p99: percentile(samples, .99) });
function measure(samples, iteration, fn) {
  const started = performance.now();
  fn();
  if (iteration >= warmup) samples.push(performance.now() - started);
}

try {
  for (const size of sizes) {
    const directory = path.join(root, String(size));
    fs.mkdirSync(directory, { mode: 0o700 });
    const jsonFile = path.join(directory, 'synthetic.json');
    const sqliteFile = path.join(directory, 'synthetic.sqlite');
    const snapshot = { plans: Array.from({ length: size }, (_, id) => ({ id, revision: 0, payload })), audit: [] };
    writeDurableJson(jsonFile, snapshot);
    const db = new DatabaseSync(sqliteFile);
    const jsonTimes = [], sqliteTimes = [];
    let sqliteVersion;
    try {
      assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal');
      db.exec('PRAGMA synchronous=FULL; CREATE TABLE plans(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL); CREATE TABLE audit(id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL, revision INTEGER NOT NULL);');
      assert.equal(db.prepare('PRAGMA synchronous').get().synchronous, 2);
      sqliteVersion = db.prepare('SELECT sqlite_version() AS version').get().version;
      const insert = db.prepare('INSERT INTO plans VALUES (?, ?, ?)');
      db.exec('BEGIN');
      for (const row of snapshot.plans) insert.run(row.id, row.revision, row.payload);
      db.exec('COMMIT');
      const update = db.prepare('UPDATE plans SET revision = revision + 1 WHERE id = ? AND revision = ?');
      const audit = db.prepare('INSERT INTO audit VALUES (?, ?, ?)');
      const expected = new Map();
      for (let i = 0; i < warmup + repetitions; i++) {
        const id = (i * 17) % size;
        const revision = (expected.get(id) ?? 0) + 1;
        expected.set(id, revision);
        const jsonWrite = () => {
          snapshot.plans[id].revision++;
          snapshot.audit.push({ id: i, plan_id: id, revision });
          writeDurableJson(jsonFile, snapshot);
        };
        const sqliteWrite = () => {
          db.exec('BEGIN IMMEDIATE');
          try {
            assert.equal(update.run(id, revision - 1).changes, 1);
            audit.run(i, id, revision);
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
        };
        // Alternate ordering to reduce systematic first/second-engine bias.
        if (i % 2 === 0) {
          measure(jsonTimes, i, jsonWrite); measure(sqliteTimes, i, sqliteWrite);
        } else {
          measure(sqliteTimes, i, sqliteWrite); measure(jsonTimes, i, jsonWrite);
        }
      }
      const persisted = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
      assert.deepEqual(persisted, snapshot);
      const rows = db.prepare('SELECT id, revision, payload FROM plans ORDER BY id').all().map(row => ({ ...row }));
      const audits = db.prepare('SELECT id, plan_id, revision FROM audit ORDER BY id').all().map(row => ({ ...row }));
      assert.deepEqual(rows, persisted.plans);
      assert.deepEqual(audits, persisted.audit);
      for (const row of rows) assert.equal(row.revision, expected.get(row.id) ?? 0);
      assert.equal(audits.length, warmup + repetitions);
      assert.equal(jsonTimes.length, repetitions);
      assert.equal(sqliteTimes.length, repetitions);
    } finally { db.close(); }
    results.push({ size, sqliteVersion, jsonMs: summarize(jsonTimes), sqliteMs: summarize(sqliteTimes) });
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch, warmup, repetitions, results }, null, 2));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
