import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,writeFileSync,readFileSync,readdirSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SNAPSHOT_INVENTORY } from '../../server/db/academic-reference-integrity.ts';
const script=fileURLToPath(new URL('./migration-preflight.mjs',import.meta.url));
const run=(args)=>spawnSync(process.execPath,['--experimental-strip-types',script,...args],{encoding:'utf8',timeout:15000});
const clean=()=>Object.fromEntries(Object.entries(SNAPSHOT_INVENTORY).filter(([,kind])=>!kind.startsWith('optional')).map(([name,kind])=>[name,kind.endsWith('array')?[]:{}]));
function withFile(body,fn){
  const dir=mkdtempSync(join(tmpdir(),'darschin-migration-'));
  const file=join(dir,'PRIVATE_FIXTURE_FILENAME.json');
  try{
    writeFileSync(file,body,{mode:0o600});
    fn(file);
    assert.equal(readFileSync(file,'utf8'),body);
    assert.deepEqual(readdirSync(dir),['PRIVATE_FIXTURE_FILENAME.json']);
  }finally{rmSync(dir,{recursive:true,force:true});}
}
test('exact CLI reads an explicitly supplied snapshot and never writes it',()=>{
  const data=clean();
  data.users=[{id:'PRIVATE_FIXTURE_ACCOUNT',password:'PRIVATE_FIXTURE_VERIFIER'}];
  withFile(JSON.stringify(data),file=>{
    const result=run(['--snapshot',file]);
    assert.equal(result.status,0);
    const report=JSON.parse(result.stdout);
    assert.equal(report.collectionCounts.users,1);
    assert.equal(report.readyForFurtherReview,true);
    assert.equal(report.collectionCounts.studentPlans,0);
    assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE_FIXTURE/);
  });
});
test('review-needed status counts invalid/duplicate records without revealing them',()=>{
  const data=clean();
  data.users=[{id:'PRIVATE_FIXTURE_ACCOUNT'},{id:'PRIVATE_FIXTURE_ACCOUNT'}];
  data.PRIVATE_FIXTURE_UNKNOWN='PRIVATE_FIXTURE_VALUE';
  withFile(JSON.stringify(data),file=>{
    const result=run(['--snapshot',file]);
    assert.equal(result.status,1);
    const report=JSON.parse(result.stdout);
    assert.equal(report.readyForFurtherReview,false);
    assert.equal(report.issueCounts.DUPLICATE_IDENTITY,1);
    assert.equal(report.issueCounts.UNCLASSIFIED_FIELD,1);
    assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE_FIXTURE/);
  });
});
test('malformed input and omitted path have sanitized errors and no writes',()=>{
  withFile('{"PRIVATE_FIXTURE_BAD_JSON":',file=>{
    const invalid=run(['--snapshot',file]);
    assert.equal(invalid.status,2);
    assert.equal(invalid.stdout,'');
    assert.doesNotMatch(invalid.stderr,/PRIVATE_FIXTURE/);
  });
  const missing=run([]);
  assert.equal(missing.status,2);
  assert.equal(missing.stdout,'');
});
