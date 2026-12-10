// Explicit offline, read-only snapshot preflight. Never imports/initializes
// LocalDatabase, contacts a server, creates a backup or writes to the source.
import { readFileSync } from 'node:fs';
import { inspectMigrationSnapshot } from '../../server/db/academic-reference-integrity.ts';

if(process.argv.length!==4||process.argv[2]!=='--snapshot'){
  console.error('Usage: node --experimental-strip-types scripts/research/migration-preflight.mjs --snapshot <private-copy>');
  process.exitCode=2;
}else{
  try{
    const snapshot=JSON.parse(readFileSync(process.argv[3],'utf8'));
    const result=inspectMigrationSnapshot(snapshot);
    console.log(JSON.stringify(result,null,2));
    if(!result.readyForFurtherReview)process.exitCode=1;
  }catch{
    // Do not emit filenames, JSON fragments, exceptions or private identities.
    console.error('Snapshot could not be inspected.');
    process.exitCode=2;
  }
}
