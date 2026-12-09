import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

// Standalone research probe: no application DB, config, or real records.
function connect(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  return db;
}
function initialize(file) {
  const db = connect(file);
  try {
    assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal');
    db.exec(`CREATE TABLE plans(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE audit(revision INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL REFERENCES plans(id));
      INSERT INTO plans VALUES (1, 0, 'initial');`);
  } finally { db.close(); }
}
function inspect(file) {
  const db = connect(file);
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    return { plan: { ...db.prepare('SELECT revision, payload FROM plans WHERE id=1').get() },
      audit: db.prepare('SELECT revision FROM audit ORDER BY revision').all().map(row => row.revision) };
  } finally { db.close(); }
}
function isolated(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-recovery-'));
  try { const file = path.join(dir, 'synthetic.sqlite'); initialize(file); run(file, dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const before = { plan: { revision: 0, payload: 'initial' }, audit: [] };
const after = { plan: { revision: 1, payload: 'updated' }, audit: [1] };
function write(db, checkpoint = () => {}) {
  db.exec('BEGIN IMMEDIATE'); checkpoint('begin');
  assert.equal(db.prepare("UPDATE plans SET revision=1, payload='updated' WHERE id=1 AND revision=0").run().changes, 1);
  checkpoint('plan');
  db.exec('INSERT INTO audit VALUES (1, 1)'); checkpoint('audit');
  db.exec('COMMIT'); checkpoint('commit');
}
if (process.argv[2] === '--crash-child') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-crash-child-'));
  // Child can only act on a copied synthetic DB supplied over stdin, never an arbitrary path.
  try {
    const file = path.join(dir, 'synthetic.sqlite');
    fs.writeFileSync(file, fs.readFileSync(0));
    const db = connect(file);
    write(db, stage => {
      if (stage === process.argv[3]) {
        fs.writeSync(1, JSON.stringify({ dir, stage }) + '\n');
        process.kill(process.pid, 'SIGKILL');
      }
    });
    throw new Error('Crash checkpoint not reached');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
} else {
  for (const stage of ['begin', 'plan', 'audit', 'commit']) {
    test(`process death after ${stage}: recover consistent plan and audit (10 runs)`, () => {
      for (let i = 0; i < 10; i++) isolated(file => {
        const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--crash-child', stage],
          { input: fs.readFileSync(file), encoding: 'utf8', timeout: 10000 });
        assert.ifError(child.error);
        const evidence = JSON.parse(child.stdout.trim());
        assert.equal(path.dirname(evidence.dir), os.tmpdir());
        assert.ok(path.basename(evidence.dir).startsWith('darschin-crash-child-'));
        try {
          assert.equal(child.signal, 'SIGKILL');
          assert.equal(evidence.stage, stage);
          assert.deepEqual(inspect(path.join(evidence.dir, 'synthetic.sqlite')), stage === 'commit' ? after : before);
        } finally { fs.rmSync(evidence.dir, { recursive: true, force: true }); }
      });
    });
  }
  test('consistent standalone backup includes committed WAL data and remains independent', () => isolated((file, dir) => {
    const db = connect(file);
    const backup = path.join(dir, 'backup.sqlite');
    try {
      db.exec('PRAGMA wal_autocheckpoint=0');
      write(db);
      assert.ok(fs.statSync(file + '-wal').size > 32);
      db.prepare('VACUUM INTO ?').run(backup);
      db.exec("BEGIN IMMEDIATE; UPDATE plans SET revision=2, payload='later'; INSERT INTO audit VALUES (2,1); COMMIT;");
      assert.deepEqual(inspect(backup), after);
      assert.deepEqual(inspect(file), { plan: { revision: 2, payload: 'later' }, audit: [1, 2] });
    } finally { db.close(); }
  }));
}
