/** Research-only projection of a verified source into domain-specific tables. */
import { canonicalSnapshot, prepareSnapshot } from './snapshot-bridge.ts';
import { DOMAIN_TABLES, LINK_TABLES, ALL_TABLES, qualified } from './domain-schema.ts';
import { runPostgresTransaction, type PostgresTransaction, type PostgresTransactionPool } from '../../server/db/postgres-transaction.ts';

type Row=Record<string,unknown>;
type Projection={digest:string;present:{name:string;present:boolean;row_count:number}[];rows:Map<string,unknown[]>;links:Map<string,unknown[][]>};
function list(v:unknown):unknown[]{return Array.isArray(v)?v:[];}
function rows(v:unknown):Row[]{return list(v) as Row[];}
function object(v:unknown):Row{return v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};}

export function prepareDomainProjection(input:unknown,expectedDigest:string):Projection{
  const verified=prepareSnapshot(input);
  if(verified.digest!==expectedDigest)throw Error('Source digest mismatch');
  const source=JSON.parse(canonicalSnapshot(input)) as Row;
  // Singleton objects have one row when present; missing is not an empty
  // object. Arrays retain their original ordering and optional presence.
  const projected=new Map(DOMAIN_TABLES.map(spec=>[spec.table,
    spec.singleton?(Object.hasOwn(source,spec.collection)?[source[spec.collection]]:[]):list(source[spec.collection])]));
  const present=DOMAIN_TABLES.map(spec=>({name:spec.collection,present:Object.hasOwn(source,spec.collection),row_count:projected.get(spec.table)!.length}));
  const links=new Map<string,unknown[][]>(LINK_TABLES.map(spec=>[spec.table,[]]));
  const append=(table:string,...values:unknown[])=>links.get(table)!.push(values);
  for(const plan of rows(source.studentPlans)){
    const scope=[plan.userId,plan.termId];
    list(plan.selectedOfferingIds).forEach((value,i)=>append('plan_selection',...scope,i,value));
    list(plan.wishlistCourseIds).forEach((value,i)=>append('plan_wishlist',...scope,i,value));
    if(Array.isArray(plan.coursePriorities))plan.coursePriorities.forEach((value,i)=>append('plan_priority',...scope,i,value,'ordered',null));
    else Object.entries(object(plan.coursePriorities)).forEach(([course,rank],i)=>append('plan_priority',...scope,i,course,'legacy',rank));
    for(const [course,groups] of Object.entries(object(plan.offeringPriorities)))
      list(groups).forEach((value,i)=>append('plan_fallback',...scope,course,i,value));
  }
  for(const survey of rows(source.demandSurveys))list(survey.courseIds).forEach((course,i)=>append('survey_course',survey.id,i,course));
  for(const response of rows(source.demandResponses))list(response.courseIds).forEach((course,i)=>append('response_course',response.id,i,course));
  return {digest:verified.digest,present,rows:projected,links};
}
const lock=async(tx:PostgresTransaction,mode:'SHARE'|'EXCLUSIVE')=>tx.query('LOCK TABLE '+ALL_TABLES.map(qualified).join(',')+' IN '+mode+' MODE');
const equal=(a:unknown,b:unknown)=>canonicalSnapshot(a)===canonicalSnapshot(b);
async function verify(tx:PostgresTransaction,p:Projection){
  const marker=(await tx.query('SELECT source_digest FROM '+qualified('baseline'))).rows;
  if(marker.length!==1||marker[0].source_digest!==p.digest)throw Error('Source marker mismatch');
  const presence=(await tx.query('SELECT name,present,row_count FROM '+qualified('collection_presence'))).rows;
  const order=(v:readonly Row[])=>[...v].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  if(!equal(order(presence),order(p.present)))throw Error('Collection presence mismatch');
  let domainRows=0,linkRows=0;
  for(const spec of DOMAIN_TABLES){
    const expected=p.rows.get(spec.table)!;
    const actual=(await tx.query('SELECT ordinal,payload FROM '+qualified(spec.table)+' ORDER BY ordinal')).rows;
    if(actual.length!==expected.length||actual.some((row,i)=>row.ordinal!==i||!equal(row.payload,expected[i])))throw Error('Domain payload mismatch');
    domainRows+=actual.length;
  }
  for(const spec of LINK_TABLES){
    const expected=p.links.get(spec.table)!;
    const actual=(await tx.query('SELECT ordinal,'+spec.columns.join(',')+' FROM '+qualified(spec.table)+' ORDER BY ordinal')).rows;
    if(actual.length!==expected.length||actual.some((row,i)=>row.ordinal!==i||!equal(spec.columns.map(key=>row[key]),expected[i])))throw Error('Domain link mismatch');
    linkRows+=actual.length;
  }
  return {collections:DOMAIN_TABLES.length,linkTables:LINK_TABLES.length,domainRows,linkRows};
}

export async function projectDomainSnapshot(pool:PostgresTransactionPool,source:unknown,expectedDigest:string,failAfterRows?:number){
  let prepared:Projection;
  try{prepared=prepareDomainProjection(source,expectedDigest);}catch{return {status:'review-needed'} as const;}
  return runPostgresTransaction(pool,async tx=>{
    await lock(tx,'EXCLUSIVE');
    for(const table of ALL_TABLES){
      const count=(await tx.query('SELECT count(*)::int AS count FROM '+qualified(table))).rows[0];
      if(count?.count!==0)throw Error('Target is not empty');
    }
    await tx.query('INSERT INTO '+qualified('baseline')+'(id,source_digest) VALUES(1,$1)',[prepared.digest]);
    for(const item of prepared.present)await tx.query('INSERT INTO '+qualified('collection_presence')+'(name,present,row_count) VALUES($1,$2,$3)',[item.name,item.present,item.row_count]);
    let written=0;
    const checkpoint=()=>{written++;if(written===failAfterRows)throw Error('Synthetic partial conversion failure');};
    for(const spec of DOMAIN_TABLES){
      const values=prepared.rows.get(spec.table)!;
      for(let i=0;i<values.length;i++){
        await tx.query('INSERT INTO '+qualified(spec.table)+'(ordinal,payload) VALUES($1,$2::jsonb)',[i,canonicalSnapshot(values[i])]);
        checkpoint();
      }
    }
    for(const spec of LINK_TABLES){
      const values=prepared.links.get(spec.table)!;
      for(let i=0;i<values.length;i++){
        const placeholders=Array.from({length:spec.columns.length+1},(_,n)=>'$'+(n+1)).join(',');
        await tx.query('INSERT INTO '+qualified(spec.table)+'(ordinal,'+spec.columns.join(',')+') VALUES('+placeholders+')',[i,...values[i]]);
        checkpoint();
      }
    }
    return verify(tx,prepared);
  });
}
export async function verifyDomainSnapshot(pool:PostgresTransactionPool,source:unknown,expectedDigest:string){
  let prepared:Projection;
  try{prepared=prepareDomainProjection(source,expectedDigest);}catch{return {status:'review-needed'} as const;}
  return runPostgresTransaction(pool,async tx=>{await lock(tx,'SHARE');return verify(tx,prepared);});
}

/** Reconstruct the entire unchanged baseline from the dedicated tables alone.
 * The independently retained original digest and all link rows must agree.
 * No operational update or post-cutover rollback is authorized.
 */
export async function exportDomainBaseline(pool:PostgresTransactionPool,expectedDigest:string){
  if(!/^[a-f0-9]{64}$/.test(expectedDigest))return {status:'not-committed'} as const;
  return runPostgresTransaction(pool,async tx=>{
    await lock(tx,'SHARE');
    const presence=(await tx.query('SELECT name,present,row_count FROM '+qualified('collection_presence'))).rows;
    if(presence.length!==DOMAIN_TABLES.length)throw Error('Incomplete collection presence');
    const byName=new Map(presence.map(row=>[row.name,row]));
    const output:Row=Object.create(null);
    for(const spec of DOMAIN_TABLES){
      const meta=byName.get(spec.collection);
      const data=(await tx.query('SELECT ordinal,payload FROM '+qualified(spec.table)+' ORDER BY ordinal')).rows;
      if(!meta||typeof meta.present!=='boolean'||meta.row_count!==data.length||data.some((row,i)=>row.ordinal!==i))
        throw Error('Collection parity mismatch');
      if(!meta.present){if(data.length)throw Error('Absent collection has rows');continue;}
      if(spec.singleton&&data.length!==1)throw Error('Singleton count mismatch');
      output[spec.collection]=spec.singleton?data[0].payload:data.map(row=>row.payload);
    }
    const prepared=prepareDomainProjection(output,expectedDigest);
    await verify(tx,prepared);
    return output;
  });
}
