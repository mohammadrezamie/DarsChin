import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// Disposable synthetic probe only. No application or production access.
function commit(db, user, expectedRevision, payload, failAfterUpdate = false) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db.prepare('UPDATE plans SET payload=?,revision=revision+1 WHERE user_id=? AND revision=?').run(payload,user,expectedRevision);
    if(result.changes !== 1) { db.exec('ROLLBACK'); return false; }
    if(failAfterUpdate) throw new Error('injected failure');
    db.prepare('INSERT INTO audit(user_id,revision) VALUES (?,?)').run(user,expectedRevision+1);
    db.exec('COMMIT'); return true;
  } catch(error) { db.exec('ROLLBACK'); throw error; }
}
{
  const dir=mkdtempSync(join(tmpdir(),'darschin-tx-probe-'));
  const file=join(dir,'probe.sqlite');
  let a,b;
  const results=[];
  const pass=name=>results.push(name);
  try {
    a=new DatabaseSync(file);
    assert.equal(a.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
    a.exec("PRAGMA synchronous=FULL; CREATE TABLE plans(user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision>=0), payload TEXT NOT NULL); CREATE TABLE audit(user_id TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(user_id,revision)); INSERT INTO plans VALUES ('synthetic-a',0,'initial'),('synthetic-b',0,'untouched');");
    b=new DatabaseSync(file); b.exec('PRAGMA synchronous=FULL;');
    const read=(db,user='synthetic-a')=>({...db.prepare('SELECT revision,payload FROM plans WHERE user_id=?').get(user)});
    const audits=db=>db.prepare('SELECT count(*) AS n FROM audit').get().n;
    const revisionA=read(a).revision, revisionB=read(b).revision;
    assert.equal(commit(a,'synthetic-a',revisionA,'winner'),true);
    assert.equal(commit(b,'synthetic-a',revisionB,'stale'),false);
    assert.deepEqual(read(b),{revision:1,payload:'winner'}); assert.equal(audits(b),1);
    pass('stale writer rejected without overwriting committed plan or appending audit');
    assert.throws(()=>commit(b,'synthetic-a',1,'rollback',true),/injected failure/);
    assert.deepEqual(read(a),{revision:1,payload:'winner'}); assert.equal(audits(a),1);
    pass('failure after update rolls back plan and audit together');
    assert.equal(commit(b,'synthetic-a',1,'retry'),true);
    assert.deepEqual(read(a),{revision:2,payload:'retry'}); assert.equal(audits(a),2);
    pass('retry after rollback commits exactly one new revision and audit');
    assert.deepEqual(read(b,'synthetic-b'),{revision:0,payload:'untouched'});
    pass('another synthetic identity remains unchanged');
    assert.equal(commit(a,'missing',0,'no-op'),false); assert.equal(audits(b),2);
    pass('missing plan creates neither update nor audit');
    a.close();a=undefined;b.close();b=undefined;
    const worker = `import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[1]);
db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE;');
db.prepare('UPDATE plans SET payload=?,revision=revision+1 WHERE user_id=?').run('uncommitted','synthetic-a');
db.prepare('INSERT INTO audit(user_id,revision) VALUES (?,?)').run('synthetic-a',3);
process.kill(process.pid,'SIGKILL');`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',worker,file],{encoding:'utf8',timeout:5000});
    assert.equal(child.signal,'SIGKILL');
    a=new DatabaseSync(file);
    assert.deepEqual(read(a),{revision:2,payload:'retry'});assert.equal(audits(a),2);
    assert.equal(a.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    pass('forced process termination before commit leaves committed state intact');
    console.log(JSON.stringify({node:process.version,sqlite:a.prepare('SELECT sqlite_version() AS version').get().version,results},null,2));
  } finally { a?.close(); b?.close(); rmSync(dir,{recursive:true,force:true}); }
}
