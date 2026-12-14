'use strict';
const {performance}=require('node:perf_hooks');
const validInt=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
function percentiles(samples){
  if(!Array.isArray(samples)||!samples.length||samples.some(n=>!Number.isFinite(n)||n<0))throw Error('Invalid latency samples');
  const sorted=[...samples].sort((a,b)=>a-b);
  const at=p=>Math.round(sorted[Math.ceil(sorted.length*p)-1]*100)/100;
  return {p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99),maxMs:at(1)};
}
/** Bounded, synthetic, read-only smoke exercise. No URL/credential/payload is
 * accepted or printed here. Only the caller's fixed disposable API closures. */
async function runReadProbe(cases,{rounds=4,concurrency=4}={}){
  if(!Array.isArray(cases)||!validInt(cases.length,1,16)||!validInt(rounds,1,8)||!validInt(concurrency,1,8)||cases.length*rounds>128||
    cases.some(c=>!c||typeof c.label!=='string'||!/^[a-z][a-z-]{0,40}$/.test(c.label)||typeof c.check!=='function')||
    new Set(cases.map(c=>c.label)).size!==cases.length)throw Error('Invalid bounded read probe');
  const tasks=Array.from({length:rounds},()=>cases).flat(),rows=cases.map(c=>({label:c.label,elapsed:[],failures:0}));
  const byLabel=new Map(rows.map(r=>[r.label,r]));
  let cursor=0;
  const started=performance.now();
  await Promise.all(Array.from({length:Math.min(concurrency,tasks.length)},async()=>{
    while(cursor<tasks.length){
      const task=tasks[cursor++],row=byLabel.get(task.label),before=performance.now();
      try{if(await task.check()!==true)row.failures++;}
      catch{row.failures++;} // Never propagate request bodies, tokens or exception messages.
      finally{row.elapsed.push(performance.now()-before);}
    }
  }));
  const elapsedMs=Math.round((performance.now()-started)*100)/100;
  const failures=rows.reduce((sum,r)=>sum+r.failures,0);
  return {scope:'synthetic-local-read-only',rounds,concurrency,requests:tasks.length,failures,elapsedMs,
    ...percentiles(rows.flatMap(r=>r.elapsed)),
    cases:rows.map(r=>({label:r.label,requests:r.elapsed.length,failures:r.failures,...percentiles(r.elapsed)})),
    passed:failures===0,productionCapacityVerified:false};
}
module.exports={runReadProbe,percentiles};
