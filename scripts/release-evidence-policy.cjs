'use strict';
// A local evidence inventory, NOT an attestation verifier, deployer or authorization service.
const SHA=/^[0-9a-f]{40}$/;
const DAY=86400000;
const phases=['staging','promotion','announcement'];
const checks=Object.freeze([
  ['quality','ci','staging',7],
  ['auth-browser','ci','staging',7],
  ['multi-user-demand','ci','staging',7],
  ['preview-browser','ci','staging',7],
  ['relational-research','ci','staging',7],
  ['agent-study','ci','staging',7],
  ['source-and-dependencies','review','staging',7],
  ['branch-protection','owner','staging',7],
  ['exact-integration-review','review','staging',7],
  ['staging-health-sha','staging','promotion',1],
  ['staging-auth-otp','staging','promotion',7],
  ['staging-live-sms-delivery','staging','promotion',7],
  ['staging-public-origin','staging','promotion',1],
  ['staging-systemd-stability','staging','promotion',1],
  ['staging-filesystem-layout','staging','promotion',1],
  ['real-device-visual-review','review','promotion',7],
  ['staging-isolation','staging','promotion',7],
  ['staging-restart-durability','staging','promotion',7],
  ['staging-backup-restore','staging','promotion',7],
  ['staging-load-and-monitoring','staging','promotion',7],
  ['approved-academic-scope','owner','promotion',30],
  ['historical-security-review','owner','promotion',7],
  ['verified-domain-and-https','owner','promotion',7],
  ['release-identity-and-license','owner','promotion',7],
  ['pilot-acceptance','owner','promotion',7],
  ['production-backup-and-rollback','operator','promotion',1],
  ['explicit-production-approval','owner','promotion',1],
  ['production-health-sha','production','announcement',1],
  ['production-systemd-stability','production','announcement',1],
  ['production-filesystem-layout','production','announcement',1],
  ['production-public-origin','production','announcement',1],
  ['production-monitoring','production','announcement',1],
  ['release-announcement-approval','owner','announcement',1],
].map(([id,environment,phase,maxAgeDays])=>Object.freeze({id,environment,phase,maxAgeDays})));
const byId=new Map(checks.map(check=>[check.id,check]));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exactKeys=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const validSha=s=>typeof s==='string'&&SHA.test(s);
function makeEvidenceTemplate(sha){
  if(!validSha(sha))throw Error('Expected a lowercase full Git SHA.');
  return {version:1,sha,checks:checks.map(({id,environment})=>({id,environment,sha,status:'pending',observedAt:null}))};
}
function evaluateEvidence(input,sha,phase,now=Date.now()){
  if(!validSha(sha)||!phases.includes(phase)||!Number.isFinite(now))throw Error('Invalid release evaluation request.');
  if(!exactKeys(input,['version','sha','checks'])||input.version!==1||input.sha!==sha||!Array.isArray(input.checks)||input.checks.length>checks.length)throw Error('Invalid evidence inventory or SHA mismatch.');
  const observed=new Map();
  for(const row of input.checks){
    if(!exactKeys(row,['id','environment','sha','status','observedAt'])||!byId.has(row.id)||observed.has(row.id)||row.sha!==sha||row.environment!==byId.get(row.id).environment||!['pending','pass','fail'].includes(row.status))throw Error('Invalid, duplicate or wrong-environment evidence row.');
    if(row.status==='pending'){
      if(row.observedAt!==null)throw Error('Pending evidence must not have a timestamp.');
    }else{
      const time=typeof row.observedAt==='string'?Date.parse(row.observedAt):NaN;
      if(!Number.isFinite(time)||new Date(time).toISOString()!==row.observedAt||time>now)throw Error('Invalid or future evidence timestamp.');
    }
    observed.set(row.id,row);
  }
  const required=checks.filter(check=>phases.indexOf(check.phase)<=phases.indexOf(phase));
  const results=required.map(check=>{
    const row=observed.get(check.id);
    let status='missing';
    if(row){
      status=row.status;
      if(status==='pass'&&now-Date.parse(row.observedAt)>check.maxAgeDays*DAY)status='stale';
    }
    return {id:check.id,environment:check.environment,status};
  });
  const blockers=results.filter(row=>row.status!=='pass');
  return {sha,phase,recordedPasses:results.length-blockers.length,required:results.length,blockers,inventoryComplete:blockers.length===0,verifiedExternally:false,authorizationGranted:false};
}
module.exports={checks,phases,makeEvidenceTemplate,evaluateEvidence};
