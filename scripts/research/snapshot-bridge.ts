/**
 * Research-only snapshot bridge. The caller supplies an isolated transaction
 * pool; there is no runtime registration, connection setup or operator CLI.
 * This is a loss-detecting transfer envelope, not the final domain schema.
 */
import { createHash } from 'node:crypto';
import { SNAPSHOT_INVENTORY, inspectMigrationSnapshot } from '../../server/db/academic-reference-integrity.ts';
import { runPostgresTransaction, type PostgresTransaction, type PostgresTransactionPool } from '../../server/db/postgres-transaction.ts';

type ManifestRow = { name: string; kind: 'array' | 'object' | 'absent'; count: number; digest: string };
type PayloadRow = { name: string; ordinal: number; payload: string };
type Prepared = { digest: string; manifest: ManifestRow[]; rows: PayloadRow[] };
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');

/** Strict JSON semantics for already parsed JS values. Object key order is
 * immaterial, array order is significant. Reject unsupported values, sparse
 * arrays, nonfinite/unsafe integer values, cycles and nonplain objects.
 */
export function canonicalSnapshot(value:unknown):string {
  const active=new Set<object>();
  function visit(v:unknown,depth:number):string {
    if(depth>128)throw Error('Snapshot nesting exceeds limit');
    if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
    if(typeof v==='number'){
      if(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v)))throw Error('Unsupported number');
      return JSON.stringify(v);
    }
    if(typeof v!=='object'||active.has(v))throw Error('Unsupported JSON value');
    active.add(v);
    try{
      if(Array.isArray(v)){
        const parts:string[]=[];
        for(let i=0;i<v.length;i++){
          if(!own(v,String(i)))throw Error('Sparse array');
          parts.push(visit(v[i],depth+1));
        }
        return '['+parts.join(',')+']';
      }
      if(!record(v)||(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null))throw Error('Unsupported object');
      return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+visit(v[k],depth+1)).join(',')+'}';
    }finally{active.delete(v);}
  }
  return visit(value,0);
}

export function prepareSnapshot(input:unknown):Prepared {
  // Detach and validate before acquiring any connection. The source must
  // already be parsed with JSON-compatible precision; bytes are not retained.
  const canonical=canonicalSnapshot(input);
  const snapshot:unknown=JSON.parse(canonical);
  if(!record(snapshot)||!inspectMigrationSnapshot(snapshot).readyForFurtherReview)throw Error('Snapshot requires review');
  const manifest:ManifestRow[]=[],rows:PayloadRow[]=[];
  for(const name of Object.keys(SNAPSHOT_INVENTORY).sort()){
    if(!own(snapshot,name)){manifest.push({name,kind:'absent',count:0,digest:digest('absent')});continue;}
    const v=snapshot[name],kind=Array.isArray(v)?'array':'object';
    const values=Array.isArray(v)?v:[v];
    manifest.push({name,kind,count:values.length,digest:digest(canonicalSnapshot(v))});
    values.forEach((value,ordinal)=>rows.push({name,ordinal,payload:canonicalSnapshot(value)}));
  }
  return {digest:digest(canonical),manifest,rows};
}

async function restoreChecked(tx:PostgresTransaction,expectedDigest:string):Promise<Record<string,unknown>>{
  // Lock the full envelope for a coherent read. Future operational writes
  // do not use this schema; this is only an unchanged-baseline export.
  await tx.query('LOCK TABLE darschin_snapshot_research.baseline, darschin_snapshot_research.collection, darschin_snapshot_research.item IN SHARE MODE');
  const baseline=(await tx.query('SELECT source_digest FROM darschin_snapshot_research.baseline')).rows;
  if(baseline.length!==1||baseline[0].source_digest!==expectedDigest)throw Error('Baseline mismatch');
  const manifests=(await tx.query('SELECT name,kind,row_count,digest FROM darschin_snapshot_research.collection ORDER BY name')).rows;
  const items=(await tx.query('SELECT name,ordinal,payload FROM darschin_snapshot_research.item ORDER BY name,ordinal')).rows;
  const names=Object.keys(SNAPSHOT_INVENTORY).sort();
  if(manifests.length!==names.length)throw Error('Collection inventory mismatch');
  const output:Record<string,unknown>=Object.create(null);
  const byName=new Map<string,typeof items[number][]>();
  for(const item of items){
    if(typeof item.name!=='string'||!own(SNAPSHOT_INVENTORY,item.name))throw Error('Unexpected collection');
    const group=byName.get(item.name)??[];group.push(item);byName.set(item.name,group);
  }
  for(const row of manifests){
    const name=row.name;
    if(typeof name!=='string'||!own(SNAPSHOT_INVENTORY,name))throw Error('Unexpected manifest');
    const values=byName.get(name)??[];
    if(row.row_count!==values.length||values.some((v,i)=>v.ordinal!==i))throw Error('Ordinal/count mismatch');
    if(row.kind==='absent'){
      if(values.length||row.digest!==digest('absent'))throw Error('Absent collection mismatch');
      continue;
    }
    if(row.kind!=='array'&&(row.kind!=='object'||values.length!==1))throw Error('Collection kind mismatch');
    const value=row.kind==='array'?values.map(v=>v.payload):values[0].payload;
    if(digest(canonicalSnapshot(value))!==row.digest)throw Error('Collection digest mismatch');
    output[name]=value;
  }
  if(digest(canonicalSnapshot(output))!==expectedDigest||!inspectMigrationSnapshot(output).readyForFurtherReview)
    throw Error('Snapshot verification failed');
  return output;
}

export async function transferSnapshot(pool:PostgresTransactionPool,input:unknown,failAfterRows?:number){
  let prepared:Prepared;
  try{prepared=prepareSnapshot(input);}catch{return {status:'review-needed'} as const;}
  return runPostgresTransaction(pool,async tx=>{
    await tx.query('LOCK TABLE darschin_snapshot_research.baseline, darschin_snapshot_research.collection, darschin_snapshot_research.item IN EXCLUSIVE MODE');
    const count=(await tx.query('SELECT (SELECT count(*) FROM darschin_snapshot_research.baseline)+(SELECT count(*) FROM darschin_snapshot_research.collection)+(SELECT count(*) FROM darschin_snapshot_research.item) AS total')).rows[0];
    if(count?.total!=='0')throw Error('Target is not empty');
    await tx.query('INSERT INTO darschin_snapshot_research.baseline(id,source_digest) VALUES(1,$1)',[prepared.digest]);
    for(const row of prepared.manifest)await tx.query('INSERT INTO darschin_snapshot_research.collection(name,kind,row_count,digest) VALUES($1,$2,$3,$4)',[row.name,row.kind,row.count,row.digest]);
    let written=0;
    for(const row of prepared.rows){
      await tx.query('INSERT INTO darschin_snapshot_research.item(name,ordinal,payload) VALUES($1,$2,$3::jsonb)',[row.name,row.ordinal,row.payload]);
      written++;
      if(written===failAfterRows)throw Error('Synthetic injected failure');
    }
    // Verify the exact reconstructed state in the same transaction before
    // publishing the baseline. A failed JSONB conversion cannot drop data.
    await restoreChecked(tx,prepared.digest);
    return {digest:prepared.digest,collections:prepared.manifest.length,rows:written};
  });
}
export async function exportVerifiedBaseline(pool:PostgresTransactionPool,expectedDigest:string){
  if(!/^[a-f0-9]{64}$/.test(expectedDigest))return {status:'not-committed'} as const;
  return runPostgresTransaction(pool,tx=>restoreChecked(tx,expectedDigest));
}
