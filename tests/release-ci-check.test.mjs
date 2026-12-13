import {describe,it,expect,vi} from 'vitest';
import {evaluateRunList,inspectReleaseCI,parseArgs,requiredWorkflows} from '../scripts/check-release-ci.mjs';
const repo='mohammadrezamie/DarsChin',head='a'.repeat(40),base='b'.repeat(40);
const expected={pr:506,head,base},now=Date.parse('2026-12-13T12:00:00Z');
const pr={number:506,state:'open',head:{sha:head,ref:'release-test',repo:{full_name:repo}},base:{sha:base,ref:'main',repo:{full_name:repo}}};
const run=(path:string,id:number,extra:Record<string,unknown>={})=>({id,path,event:'pull_request',head_sha:head,head_branch:'release-test',repository:{full_name:repo},head_repository:{full_name:repo},pull_requests:[{number:506,head:pr.head,base:pr.base}],status:'completed',conclusion:'success',run_attempt:1,created_at:'2026-12-13T10:00:00Z',updated_at:'2026-12-13T10:10:00Z',...extra});
const runs=()=>Object.values(requiredWorkflows).map((path,i)=>run(path,100+i));
const list=(workflow_runs:unknown[]=runs())=>({total_count:workflow_runs.length,workflow_runs});
const json=(value:unknown)=>new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json'}});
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
    const fetcher=vi.fn().mockResolvedValueOnce(json(pr)).mockResolvedValueOnce(json(list())).mockResolvedValueOnce(json(pr));
    const r=await inspectReleaseCI(expected,fetcher,now);
    expect(r.allRequiredRunsPassed).toBe(true);
    expect(fetcher.mock.calls.map(([url])=>url)).toEqual([
      'https://api.github.com/repos/'+repo+'/pulls/506',
      'https://api.github.com/repos/'+repo+'/actions/runs?event=pull_request&head_sha='+head+'&per_page=100',
      'https://api.github.com/repos/'+repo+'/pulls/506',
    ]);
    for(const [,init] of fetcher.mock.calls){expect(init).toMatchObject({method:'GET',redirect:'error',credentials:'omit'});expect(init.headers).not.toHaveProperty('Authorization');}
    const changed=vi.fn().mockResolvedValueOnce(json(pr)).mockResolvedValueOnce(json(list())).mockResolvedValueOnce(json({...pr,head:{...pr.head,sha:base}}));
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
