import {describe,it,expect,vi} from 'vitest';
import {evaluateRunList,evaluateJobList,inspectReleaseCI,parseArgs,requiredWorkflows,requiredJobs} from '../scripts/check-release-ci.mjs';
const repo='mohammadrezamie/DarsChin',head='a'.repeat(40),base='b'.repeat(40);
const expected={pr:506,head,base},now=Date.parse('2026-12-13T12:00:00Z');
const pr={number:506,state:'open',head:{sha:head,ref:'release-test',repo:{full_name:repo}},base:{sha:base,ref:'main',repo:{full_name:repo}}};
const run=(path,id,extra={})=>({id,path,event:'pull_request',head_sha:head,head_branch:'release-test',repository:{full_name:repo},head_repository:{full_name:repo},pull_requests:[{number:506,head:pr.head,base:pr.base}],status:'completed',conclusion:'success',run_attempt:1,created_at:'2026-12-13T10:00:00Z',updated_at:'2026-12-13T10:10:00Z',...extra});
const runs=()=>Object.values(requiredWorkflows).map((path,i)=>run(path,100+i));
const list=(workflow_runs=runs())=>({total_count:workflow_runs.length,workflow_runs});
const jobList=(id,runId,attempt=1)=>{
  const jobs=Object.entries(requiredJobs[id]).map(([name,steps],i)=>({id:runId*100+i+1,name,run_id:runId,head_sha:head,run_attempt:attempt,status:'completed',conclusion:'success',started_at:'2026-12-13T10:01:00Z',completed_at:'2026-12-13T10:09:00Z',steps:steps.map((name,i)=>({name,number:i+1,status:'completed',conclusion:'success'}))}));
  return {total_count:jobs.length,jobs};
};
const mockInspection=({lastPr=pr,lastRuns=list(),changeJobs=null,firstRuns=list()}={})=>{
  const fetcher=vi.fn().mockResolvedValueOnce(json(pr)).mockResolvedValueOnce(json(firstRuns));
  const result=evaluateRunList(expected,pr,firstRuns,now);
  for(const check of result.checks){
    if(check.status==='pass'){
      const jobs=jobList(check.id,check.runId,check.runAttempt);
      if(changeJobs)changeJobs(check,jobs);
      fetcher.mockResolvedValueOnce(json(jobs));
    }
  }
  return fetcher.mockResolvedValueOnce(json(lastRuns)).mockResolvedValueOnce(json(lastPr));
};
const json=(value)=>new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json'}});
describe('exact PR CI release evidence',()=>{
  it('requires all six named workflow paths and does not authorize release',()=>{
    const r=evaluateRunList(expected,pr,list(),now);
    expect(r.checks).toHaveLength(6);expect(r.allRequiredRunsPassed).toBe(true);
    expect(r).toMatchObject({humanReviewVerified:false,branchProtectionVerified:false,liveReadinessVerified:false,authorizationGranted:false});
  });
  it('rejects stale PR head, base, fork, closed PR and malformed expected revisions',()=>{
    for(const bad of [{...pr,head:{...pr.head,sha:'c'.repeat(40)}},{...pr,base:{...pr.base,sha:'c'.repeat(40)}},{...pr,head:{...pr.head,repo:{full_name:'other/DarsChin'}}},{...pr,state:'closed'}])
      expect(()=>evaluateRunList(expected,bad,list(),now)).toThrow('PR_REVISION_MISMATCH');
    expect(()=>parseArgs(['--pr','0','--head',head,'--base',base])).toThrow();
    expect(()=>parseArgs(['--pr','506','--head','abcdefg','--base',base])).toThrow();
  });
  it('cannot substitute names, missing gates, Pages or a push run for the six paths',()=>{
    const all=runs();all.pop();
    const wrong=run('.github/workflows/pages-preview.yml',900);
    expect(evaluateRunList(expected,pr,list([...all,wrong]),now).allRequiredRunsPassed).toBe(false);
    expect(()=>evaluateRunList(expected,pr,list([...all,run(requiredWorkflows['agent-study'],901,{event:'push'})]),now)).toThrow();
    expect(evaluateRunList(expected,pr,list([...all,run(requiredWorkflows['agent-study'],902,{pull_requests:[]})]),now).checks.at(-1)?.status).toBe('revision-mismatch');
  });
  it('selects the newest run and never hides pending or failed attempts behind success',()=>{
    for(const state of [{status:'in_progress',conclusion:null},{status:'completed',conclusion:'failure'},{status:'completed',conclusion:'cancelled'},{status:'completed',conclusion:'skipped'}]){
      const r=evaluateRunList(expected,pr,list([...runs(),run(requiredWorkflows.quality,999,{...state,created_at:'2026-12-13T10:30:00Z',updated_at:'2026-12-13T10:31:00Z',run_attempt:2})]),now);
      expect(r.allRequiredRunsPassed).toBe(false);expect(r.checks[0]).toMatchObject({runId:999,runAttempt:2});
    }
  });
  it('refuses obsolete base context, missing run attempts and stale or invalid timestamps',()=>{
    const old='2026-12-01T10:00:00Z';
    for(const change of [{pull_requests:[{number:506,head:pr.head,base:{...pr.base,sha:'c'.repeat(40)}}]},{run_attempt:0},{updated_at:'2026-12-14T10:00:00Z'},{created_at:old,updated_at:old}]){
      const all=runs();all[0]=run(requiredWorkflows.quality,100,change);
      expect(evaluateRunList(expected,pr,list(all),now).allRequiredRunsPassed).toBe(false);
    }
  });
  it('rejects truncated pagination, duplicate IDs and a wrong revision in the returned list',()=>{
    expect(()=>evaluateRunList(expected,pr,{...list(),total_count:101},now)).toThrow('INCOMPLETE_RUN_LIST');
    const all=runs();expect(()=>evaluateRunList(expected,pr,list([...all,all[0]]),now)).toThrow('INVALID_RUN_LIST');
    expect(()=>evaluateRunList(expected,pr,list([...all,run('other',999,{head_sha:base})]),now)).toThrow('INVALID_RUN_LIST');
  });
  it('uses fixed public GETs with no credentials and rechecks the PR after observation',async()=>{
    const fetcher=mockInspection();
    const r=await inspectReleaseCI(expected,fetcher,now);
    expect(r).toMatchObject({allRequiredRunsPassed:true,allRequiredJobsPassed:true,ciEvidencePassed:true,mergeTreeVerified:false,artifactContentVerified:false,authorizationGranted:false});
    expect(r.jobChecks.reduce((n,row)=>n+row.jobs.length,0)).toBe(12);
    expect(fetcher.mock.calls.map(([url])=>url)).toEqual([
      'https://api.github.com/repos/'+repo+'/pulls/506',
      'https://api.github.com/repos/'+repo+'/actions/runs?event=pull_request&head_sha='+head+'&per_page=100',
      ...runs().map(run=>'https://api.github.com/repos/'+repo+'/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100'),
      'https://api.github.com/repos/'+repo+'/actions/runs?event=pull_request&head_sha='+head+'&per_page=100',
      'https://api.github.com/repos/'+repo+'/pulls/506',
    ]);
    for(const [,init] of fetcher.mock.calls){expect(init).toMatchObject({method:'GET',redirect:'error',credentials:'omit'});expect(init.headers).not.toHaveProperty('Authorization');}
    const changed=mockInspection({lastPr:{...pr,head:{...pr.head,sha:base}}});
    await expect(inspectReleaseCI(expected,changed,now)).rejects.toThrow('PR_CHANGED_DURING_OBSERVATION');
  });
  it('fails closed on HTTP errors, oversized or non-JSON responses without further requests',async()=>{
    for(const response of [new Response('rate limited',{status:403}),new Response('{}',{headers:{'content-type':'text/html'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':'5000000'}}),new Response('x'.repeat(5*1024*1024),{headers:{'content-type':'application/json'}})]){
      const fetcher=vi.fn().mockResolvedValueOnce(response);
      await expect(inspectReleaseCI(expected,fetcher,now)).rejects.toThrow();
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
});

describe('required job matrix and substantive workflow steps',()=>{
  const check=(id)=>evaluateRunList(expected,pr,list(),now).checks.find(row=>row.id===id);
  it('requires all 12 matrix and study jobs and every required substantive step',()=>{
    for(const id of Object.keys(requiredJobs)){
      const c=check(id);
      expect(evaluateJobList(expected,c,jobList(id,c.runId),now).allRequiredJobsPassed).toBe(true);
    }
  });
  it('rejects missing matrix jobs, unexpected jobs and skipped jobs despite a successful run',()=>{
    const c=check('preview-browser');
    const missing=jobList(c.id,c.runId);missing.jobs.pop();missing.total_count--;
    expect(evaluateJobList(expected,c,missing,now)).toMatchObject({allRequiredJobsPassed:false,jobs:expect.arrayContaining([expect.objectContaining({status:'missing'})])});
    const unexpected=jobList(c.id,c.runId);unexpected.jobs[0].name='substitute'; 
    expect(evaluateJobList(expected,c,unexpected,now).unexpectedJobCount).toBe(1);
    const skipped=jobList(c.id,c.runId);skipped.jobs[0].conclusion='skipped';
    expect(evaluateJobList(expected,c,skipped,now).allRequiredJobsPassed).toBe(false);
  });
  it('requires actual success of checkout, application tests and smoke, even when the job reports success',()=>{
    const c=check('quality');
    for(const change of [steps=>{steps.pop()},steps=>{steps[2].conclusion='skipped'},steps=>{steps[2].status='in_progress'},steps=>{steps.push({...steps[0],number:999})}]){
      const jobs=jobList(c.id,c.runId);change(jobs.jobs[0].steps);
      expect(evaluateJobList(expected,c,jobs,now).allRequiredJobsPassed).toBe(false);
    }
  });
  it('refuses truncated, foreign, duplicated, future-attempt and wrong-head job lists',()=>{
    const c=check('auth-browser');
    for(const change of [l=>{l.total_count++},l=>{l.jobs[0].run_id++},l=>{l.jobs[0].head_sha=base},l=>{l.jobs[0].run_attempt++},l=>{l.jobs[1].id=l.jobs[0].id},l=>{l.jobs[1].name=l.jobs[0].name}]){
      const jobs=jobList(c.id,c.runId);change(jobs);
      expect(()=>evaluateJobList(expected,c,jobs,now)).toThrow();
    }
  });
  it('permits retained successful earlier attempts only within the exact same run and rejects stale or invalid completion',()=>{
    const c={...check('quality'),runAttempt:2};
    const jobs=jobList(c.id,c.runId,1);
    expect(evaluateJobList(expected,c,jobs,now).allRequiredJobsPassed).toBe(true);
    for(const ended of ['2026-12-14T10:00:00Z','2026-12-13T09:00:00Z','invalid']){
      jobs.jobs[0].completed_at=ended;
      expect(evaluateJobList(expected,c,jobs,now).allRequiredJobsPassed).toBe(false);
    }
  });
  it('does not report CI evidence success when a green run has an incomplete required job',async()=>{
    const fetcher=mockInspection({changeJobs:(check,jobs)=>{if(check.id==='preview-browser'){jobs.jobs.pop();jobs.total_count--;}}});
    const result=await inspectReleaseCI(expected,fetcher,now);
    expect(result).toMatchObject({allRequiredRunsPassed:true,allRequiredJobsPassed:false,ciEvidencePassed:false});
  });
  it('rechecks the run list and refuses a rerun or a newer run that appeared during observation',async()=>{
    const changed=runs();changed[0].run_attempt=2;
    await expect(inspectReleaseCI(expected,mockInspection({lastRuns:list(changed)}),now)).rejects.toThrow('CI_CHANGED_DURING_OBSERVATION');
  });
  it('never queries a failed workflow for job evidence or converts it to a pass',async()=>{
    const failed=runs();failed[0].conclusion='failure';
    const fetcher=mockInspection({firstRuns:list(failed),lastRuns:list(failed)});
    const result=await inspectReleaseCI(expected,fetcher,now);
    expect(result.ciEvidencePassed).toBe(false);
    expect(result.jobChecks[0].reason).toBe('workflow-not-passed');
    expect(fetcher.mock.calls.some(([url])=>url.includes('/runs/100/jobs'))).toBe(false);
  });
});
