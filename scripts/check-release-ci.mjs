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
// Required matrix jobs and substantive steps, checked against the reviewed workflow
// sources. A skipped job or step cannot be accepted just because the run is green.
const researchSteps=Object.freeze([
  'Verify Node runtime for isolated persistence probes',
  'Verify exact-checkout durable JSON and SQLite baseline',
  'Verify offline migration preflight and private output boundary',
  'Verify SQLite atomic writes and crash recovery',
  'Install research-only driver',
  'Verify identical workloads and report latency',
  'Verify durable plan receipts, replay, and atomic rollback',
  'Rehearse plan migration and verify rollback boundaries',
  'Verify PostgreSQL row-level authorization using real restricted logins',
  'Verify restricted transactional writes and session revocation',
  'Install isolated Node PostgreSQL research driver',
  'Verify actual TypeScript repository against PostgreSQL',
  'Rehearse whole-snapshot transfer and verified baseline recovery',
  'Rehearse domain-specific PostgreSQL projection and constraint parity',
  'Verify scoped SQL academic read model and measure unrelated catalogue load',
  'Verify scoped SQL demand reports, aggregate parity and unrelated response load',
  'Verify transactional SQL demand submission, concurrent conflict and rollback',
  'Verify atomic SQL group creation and whole-group publication',
  'Compare concurrent transactions and verify every audit record',
]);
const browserJobs=(prefix,task,extra=[])=>Object.fromEntries(['desktop','mobile'].map(viewport=>[
  prefix+' / Chromium / '+viewport,['Checkout reviewed source','Install Bun','Build locked production bundle','Configure the hosted Ubuntu archive','Install isolated pinned browser tooling',task,...extra,'Upload non-sensitive check summary only']
]));
const previewSteps=['Checkout synthetic preview source','Install Bun','Install locked application dependencies','Build the static Pages preview without deployment','Configure the hosted Ubuntu archive','Install isolated pinned browser tooling','Run real browser smoke and responsive checks','Preserve synthetic screenshots and diagnostics'];
const jobContract={
  quality:{'Typecheck / Tests / Build':['Checkout main commit','Install Bun','Verify isolated synthetic test database and production bundle','Exercise bundled API lifecycle in isolated production mode','Report verified commit']},
  'auth-browser':browserJobs('Authentication','Exercise actual login and CAPTCHA on disposable backend',['Exercise operational VAHEDCHI phase-one bundle']),
  'multi-user-demand':browserJobs('Demand','Exercise real scoped demand and historical access on disposable backend'),
  'preview-browser':Object.fromEntries(['chromium / desktop','chromium / mobile','firefox / desktop','webkit / mobile'].map(entry=>['Browser preview / '+entry,previewSteps])),
  'relational-research':{compare:researchSteps},
  'agent-study':{'study-declaration':['Validate baseline declarations without token, checkout, or contributor code'],'relevant-skill-audit':['Match declared skills to changed-file categories without checking out or executing PR code']},
};
export const requiredJobs=Object.freeze(Object.fromEntries(Object.entries(jobContract).map(([id,jobs])=>[id,Object.freeze(Object.fromEntries(Object.entries(jobs).map(([name,steps])=>[name,Object.freeze([...steps])])))])));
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
export function evaluateJobList(input,check,list,now=Date.now()){
  const expected=normalize(input);
  if(!obj(check)||!Object.hasOwn(requiredJobs,check.id)||check.status!=='pass'||!positive(check.runId)||!positive(check.runAttempt)||!Number.isFinite(now))throw Error('INVALID_EXPECTED_JOB_REVISION');
  const contract=requiredJobs[check.id];
  if(!obj(list)||!Array.isArray(list.jobs)||!Number.isSafeInteger(list.total_count)||list.total_count!==list.jobs.length||list.total_count<0||list.total_count>100)throw Error('INCOMPLETE_JOB_LIST');
  const ids=new Set(),names=new Map();
  for(const job of list.jobs){
    if(!obj(job)||!positive(job.id)||ids.has(job.id)||typeof job.name!=='string'||names.has(job.name)||job.run_id!==check.runId||job.head_sha!==expected.head||!positive(job.run_attempt)||job.run_attempt>check.runAttempt)throw Error('INVALID_JOB_LIST');
    ids.add(job.id);names.set(job.name,job);
  }
  const jobs=Object.entries(contract).map(([name,steps])=>{
    const job=names.get(name);
    if(!job)return {name,status:'missing'};
    const row={name,jobId:job.id,runAttempt:job.run_attempt};
    if(job.status!=='completed')return {...row,status:'pending'};
    if(job.conclusion!=='success')return {...row,status:'not-success'};
    const started=timestamp(job.started_at),finished=timestamp(job.completed_at);
    if(!Number.isFinite(started)||!Number.isFinite(finished)||finished<started||finished>now||now-finished>7*DAY)return {...row,status:'invalid-or-stale-timestamp'};
    if(!Array.isArray(job.steps)||job.steps.length>100)return {...row,status:'invalid-step-list'};
    const byName=new Map(),numbers=new Set();
    for(const step of job.steps){
      if(!obj(step)||typeof step.name!=='string'||!positive(step.number)||numbers.has(step.number)||byName.has(step.name))return {...row,status:'invalid-step-list'};
      numbers.add(step.number);byName.set(step.name,step);
    }
    const incomplete=steps.filter(step=>byName.get(step)?.status!=='completed'||byName.get(step)?.conclusion!=='success');
    if(incomplete.length)return {...row,status:'required-step-not-success',incompleteSteps:incomplete};
    return {...row,status:'pass',observedAt:new Date(finished).toISOString()};
  });
  const unexpectedJobCount=list.jobs.filter(job=>!Object.hasOwn(contract,job.name)).length;
  return {id:check.id,jobs,unexpectedJobCount,allRequiredJobsPassed:unexpectedJobCount===0&&jobs.every(job=>job.status==='pass')};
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
  const runPath='/actions/runs?event=pull_request&head_sha='+expected.head+'&per_page=100';
  const list=await get(runPath);
  const result=evaluateRunList(expected,first,list,now);
  const jobChecks=[];
  // Query only green runs. Latest filter must return all required jobs, including
  // any retained successful jobs of an earlier attempt of this same run.
  for(const check of result.checks){
    if(check.status!=='pass'){
      jobChecks.push({id:check.id,jobs:[],unexpectedJobCount:0,allRequiredJobsPassed:false,reason:'workflow-not-passed'});
      continue;
    }
    const jobs=await get('/actions/runs/'+check.runId+'/jobs?filter=latest&per_page=100');
    jobChecks.push(evaluateJobList(expected,check,jobs,now));
  }
  // A run can be retried or superseded during the job reads without changing the PR SHA.
  const finalRuns=evaluateRunList(expected,first,await get(runPath),now);
  if(JSON.stringify(finalRuns.checks)!==JSON.stringify(result.checks))throw Error('CI_CHANGED_DURING_OBSERVATION');
  const last=await get(prPath);
  if(!matchesPullRequest(last,expected)||last.head.ref!==first.head.ref)throw Error('PR_CHANGED_DURING_OBSERVATION');
  const allRequiredJobsPassed=jobChecks.every(row=>row.allRequiredJobsPassed);
  return {...result,jobChecks,allRequiredJobsPassed,ciEvidencePassed:result.allRequiredRunsPassed&&allRequiredJobsPassed,mergeTreeVerified:false,artifactContentVerified:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const result=await inspectReleaseCI(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify(result,null,2));
    if(!result.ciEvidencePassed)process.exitCode=1;
  }catch{
    console.error('CI inspection unavailable or invalid; expected --pr <number> --head <full-sha> --base <full-sha>. No release authorization.');
    process.exitCode=2;
  }
}
