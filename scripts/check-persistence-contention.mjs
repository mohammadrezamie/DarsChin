import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';

// Standalone synthetic probe. The parent creates the only database path.
if (!isMainThread) {
  const { file, worker, count, barrier, workers } = workerData;
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout=10000; PRAGMA synchronous=FULL;');
    const read = db.prepare('SELECT revision FROM plans WHERE id=1');
    const update = db.prepare('UPDATE plans SET revision=revision+1 WHERE id=1 AND revision=?');
    const audit = db.prepare('INSERT INTO audit VALUES (?,?)');
    let stale = 0;
    // All workers see the same first revision before any can write.
    let revision = read.get().revision;
    const ready = new Int32Array(barrier);
    if (Atomics.add(ready,0,1)+1 === workers) Atomics.notify(ready,0);
    else while (Atomics.load(ready,0) < workers) Atomics.wait(ready,0,Atomics.load(ready,0),1000);
    const start = performance.now();
    for (let i=0; i<count; i++) {
      let committed = false;
      for (let attempt=0; attempt<1000; attempt++) {
        if (i!==0 || attempt!==0) revision = read.get().revision;
        db.exec('BEGIN IMMEDIATE');
        try {
          if (update.run(revision).changes !== 1) {
            db.exec('ROLLBACK'); stale++; continue;
          }
          audit.run(`${worker}:${i}`, revision+1);
          db.exec('COMMIT'); committed=true; break;
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      }
      assert(committed,'retry budget exhausted');
    }
    parentPort.postMessage({worker,committed:count,stale,elapsedMs:Math.round(performance.now()-start)});
  } finally { db.close(); }
} else {
  const dir = mkdtempSync(join(tmpdir(),'darschin-contention-'));
  const file = join(dir,'probe.sqlite');
  const workers=4, count=100;
  let db; const active=[];
  try {
    db=new DatabaseSync(file);
    assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
    db.exec('PRAGMA synchronous=FULL; CREATE TABLE plans(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL); INSERT INTO plans VALUES(1,0); CREATE TABLE audit(operation TEXT PRIMARY KEY,revision INTEGER NOT NULL UNIQUE);');
    const barrier=new SharedArrayBuffer(4);
    const start=performance.now();
    const results=await Promise.all(Array.from({length:workers},(_,worker)=>new Promise((resolve,reject)=>{
      const thread=new Worker(new URL(import.meta.url),{workerData:{file,worker,count,barrier,workers}});
      active.push(thread); let result;
      thread.on('message',value=>{result=value;}); thread.once('error',reject);
      thread.once('exit',code=>code===0&&result?resolve(result):reject(Error(`worker ${worker} exited ${code}`)));
    })));
    const total=workers*count;
    assert.equal(db.prepare('SELECT revision FROM plans WHERE id=1').get().revision,total);
    const rows=db.prepare('SELECT operation,revision FROM audit ORDER BY revision').all();
    assert.deepEqual(rows.map(row=>row.revision),Array.from({length:total},(_,i)=>i+1));
    assert.deepEqual(new Set(rows.map(row=>row.operation)),new Set(Array.from({length:workers},(_,w)=>Array.from({length:count},(_,i)=>`${w}:${i}`)).flat()));
    assert(results.reduce((sum,row)=>sum+row.stale,0)>=workers-1);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    console.log(JSON.stringify({node:process.version,sqlite:db.prepare('SELECT sqlite_version() AS version').get().version,workers,total,elapsedMs:Math.round(performance.now()-start),results,integrity:'ok'},null,2));
  } finally { await Promise.all(active.map(w=>w.terminate())); db?.close(); rmSync(dir,{recursive:true,force:true}); }
}
