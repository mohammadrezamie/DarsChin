import {pathToFileURL} from 'node:url';

const REPO='mohammadrezamie/DarsChin';
const API='https://api.github.com/repos/'+REPO;
const SHA=/^[a-f0-9]{40}$/;
const DAY=86400000;
const MAX_BODY=4*1024*1024;
export const requiredWorkflows=Object.freeze({
  'quality':'.github/workflows/main-quality-gate.yml',
  'auth-browser':'.github/workflows/browser-auth-gate.yml',
  'multi-user-demand':'.github/workflows/browser-demand-gate.yml',
  'preview-browser':'.github/workflows/browser-preview-gate.yml',
  'relational-research':'.github/workflows/relational-engine-research.yml',
  'agent-study':'.github/workflows/agent-study-evidence.yml',
});
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const validSha=s=>typeof s==='string'&&SHA.test(s);
function normalize(input){
  if(!obj(input)||!positive(input.pr)||!validSha(input.head)||!validSha(input.base)||input.head===input.base)throw Error('INVALID_EXPECTED_REVISION');
  return {pr:input.pr,head:input.head,base:input.base};
}
export function parseArgs(args){
  if(args.length!==6||args[0]!=='--pr'||args[2]!=='--head'||args[4]!=='--base'||!(/^[1-9]\d*$/.test(args[1])))throw Error('INVALID_ARGUMENTS');
  return normalize({pr:Number(args[1]),head:args[3],base:args[5]});
}
const repoMatches=value=>typeof value==='string'&&value.toLowerCase()===REPO.toLowerCase();
function matchesPullRequest(pr,expected){
  return obj(pr)&&pr.number===expected.pr&&pr.state==='open'&&pr.head?.sha===expected.head&&pr.base?.sha===expected.base&&pr.base?.ref==='main'&&typeof pr.head?.ref==='string'&&pr.head.ref!==''&&repoMatches(pr.head?.repo?.full_name)&&repoMatches(pr.base?.repo?.full_name);
}
function runMatchesPR(run,expected,pr){
  return run.event==='pull_request'&&run.head_sha===expected.head&&run.head_branch===pr.head.ref&&repoMatches(run.repository?.full_name)&&repoMatches(run.head_repository?.full_name)&&Array.isArray(run.pull_requests)&&run.pull_requests.some(p=>p.number===expected.pr&&p.head?.sha===expected.head&&p.base?.sha===expected.base&&p.head?.ref===pr.head.ref&&p.base?.ref==='main');
}
function timestamp(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value))return NaN;
  const time=Date.parse(value);
  return Number.isFinite(time)&&new Date(time).toISOString()===value.slice(0,-1)+'.000Z'?time:NaN;
}
export function evaluateRunList(input,pr,list,now=Date.now()){
  const expected=normalize(input);
  if(!matchesPullRequest(pr,expected))throw Error('PR_REVISION_MISMATCH');
  if(!Number.isFinite(now)||!obj(list)||!Number.isSafeInteger(list.total_count)||!Array.isArray(list.workflow_runs)||list.total_count!==list.workflow_runs.length||list.total_count>100||list.total_count<0)throw Error('INCOMPLETE_RUN_LIST');
  const ids=new Set();
  for(const run of list.workflow_runs){
    if(!obj(run)||!positive(run.id)||ids.has(run.id)||run.head_sha!==expected.head||run.event!=='pull_request'||!Number.isFinite(timestamp(run.created_at))||timestamp(run.created_at)>now)throw Error('INVALID_RUN_LIST');
    ids.add(run.id);
  }
  const checks=Object.entries(requiredWorkflows).map(([id,path])=>{
    // A newer failed/pending run must never be hidden by an older green run.
    const candidates=list.workflow_runs.filter(run=>run.path===path)
      .sort((a,b)=>timestamp(b.created_at)-timestamp(a.created_at)||b.id-a.id);
    const run=candidates[0];
    if(!run)return {id,status:'missing'};
    const evidence={id,runId:run.id,runAttempt:positive(run.run_attempt)?run.run_attempt:null};
    if(!runMatchesPR(run,expected,pr)||!evidence.runAttempt)return {...evidence,status:'revision-mismatch'};
    const updated=timestamp(run.updated_at);
    if(!Number.isFinite(updated)||updated<timestamp(run.created_at)||updated>now)return {...evidence,status:'invalid-timestamp'};
    if(run.status!=='completed')return {...evidence,status:'pending'};
    if(run.conclusion!=='success')return {...evidence,status:'not-success'};
    if(now-updated>7*DAY)return {...evidence,status:'stale'};
    return {...evidence,status:'pass',observedAt:new Date(updated).toISOString()};
  });
  return {repository:REPO,...expected,checks,allRequiredRunsPassed:checks.every(row=>row.status==='pass'),humanReviewVerified:false,branchProtectionVerified:false,liveReadinessVerified:false,authorizationGranted:false};
}
async function readJson(response){
  if(response.redirected||response.status!==200||(response.headers.get('content-type')||'').split(';',1)[0].trim().toLowerCase()!=='application/json'){
    await response.body?.cancel().catch(()=>{});
    throw Error('GITHUB_API_UNAVAILABLE');
  }
  const declared=response.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_BODY)){
    await response.body?.cancel().catch(()=>{});
    throw Error('GITHUB_RESPONSE_LIMIT');
  }
  if(!response.body)throw Error('GITHUB_RESPONSE_INVALID');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_BODY)throw Error('GITHUB_RESPONSE_LIMIT');
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    return JSON.parse(text);
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function inspectReleaseCI(input,fetcher=globalThis.fetch,now=Date.now()){
  const expected=normalize(input);
  async function get(path){
    // Public repository, fixed HTTPS API, no credential/token/redirect handling.
    const response=await fetcher(API+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',
      headers:{accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
    return readJson(response);
  }
  const prPath='/pulls/'+expected.pr;
  const first=await get(prPath);
  if(!matchesPullRequest(first,expected))throw Error('PR_REVISION_MISMATCH');
  const list=await get('/actions/runs?event=pull_request&head_sha='+expected.head+'&per_page=100');
  const result=evaluateRunList(expected,first,list,now);
  const last=await get(prPath);
  if(!matchesPullRequest(last,expected)||last.head.ref!==first.head.ref)throw Error('PR_CHANGED_DURING_OBSERVATION');
  return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const result=await inspectReleaseCI(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify(result,null,2));
    if(!result.allRequiredRunsPassed)process.exitCode=1;
  }catch{
    console.error('CI inspection unavailable or invalid; expected --pr <number> --head <full-sha> --base <full-sha>. No release authorization.');
    process.exitCode=2;
  }
}
