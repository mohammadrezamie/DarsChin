import {describe,it,expect,vi} from 'vitest';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {runReadProbe,percentiles}=require('../scripts/synthetic-read-probe.cjs');
describe('bounded synthetic API read probe',()=>{
  it('uses nearest rank and does not mutate latency input',()=>{
    const samples=[50,10,30,20,40];
    expect(percentiles(samples)).toEqual({p50Ms:30,p95Ms:50,p99Ms:50,maxMs:50});
    expect(samples).toEqual([50,10,30,20,40]);
    for(const invalid of [[],[NaN],[-1]])expect(()=>percentiles(invalid)).toThrow();
  });
  it('runs every case exactly once per round with bounded active work',async()=>{
    let active=0,peak=0;
    const check=vi.fn(async()=>{active++;peak=Math.max(peak,active);await new Promise(resolve=>setImmediate(resolve));active--;return true;});
    const result=await runReadProbe([{label:'student-plan',check},{label:'manager-report',check}],{rounds:4,concurrency:3});
    expect(peak).toBe(3);expect(check).toHaveBeenCalledTimes(8);
    expect(result).toMatchObject({requests:8,failures:0,passed:true,productionCapacityVerified:false});
    expect(result.cases.map(r=>r.requests)).toEqual([4,4]);
    expect(result.p99Ms).toBeGreaterThanOrEqual(result.p50Ms);
  });
  it('counts failures and drains all scheduled requests without exposing errors or values',async()=>{
    const rejected=vi.fn(async()=>{throw Error('synthetic-private-exception');});
    const wrong=vi.fn(async()=>({token:'synthetic-private-value'}));
    const ok=vi.fn(async()=>true);
    const result=await runReadProbe([{label:'student-plan',check:rejected},{label:'manager-report',check:wrong},{label:'health',check:ok}],{rounds:2,concurrency:2});
    expect(result).toMatchObject({requests:6,failures:4,passed:false});
    expect(result.cases.map(r=>r.failures)).toEqual([2,2,0]);
    expect(JSON.stringify(result)).not.toContain('synthetic-private');
    expect(ok).toHaveBeenCalledTimes(2);
  });
  it('rejects invalid bounds and duplicate or unsafe labels before calling any case',async()=>{
    const check=vi.fn(async()=>true),cases=[{label:'health',check}];
    for(const [items,options] of [[[],{}],[cases,{rounds:9}],[cases,{concurrency:0}],[cases,{concurrency:9}],[[...cases,...cases],{}],[[{label:'https://example.invalid',check}],{}]]){
      await expect(runReadProbe(items,options)).rejects.toThrow();
    }
    expect(check).not.toHaveBeenCalled();
  });
});
