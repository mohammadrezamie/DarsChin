import {describe,it,expect} from 'vitest';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {checks,makeEvidenceTemplate,evaluateEvidence}=require('../scripts/release-evidence-policy.cjs');
const {parseArgs,readInventory}=require('../scripts/release-evidence-gate.cjs');
const SHA='a'.repeat(40), now=Date.parse('2026-12-13T00:00:00.000Z');
type Row={id:string;environment:string;sha:string;status:string;observedAt:string|null};
const pass=()=>{const doc=makeEvidenceTemplate(SHA);doc.checks=doc.checks.map((r:Row)=>({...r,status:'pass',observedAt:new Date(now).toISOString()}));return doc;};
describe('release evidence inventory is separate from authorization',()=>{
  it('defaults to all pending and gates all three release phases',()=>{
    const doc=makeEvidenceTemplate(SHA);
    for(const phase of ['staging','promotion','announcement']){
      const r=evaluateEvidence(doc,SHA,phase,now);
      expect(r.inventoryComplete).toBe(false);expect(r.recordedPasses).toBe(0);
    }
    expect(evaluateEvidence(doc,SHA,'announcement',now).required).toBe(checks.length);
  });
  it('requires all six CI gates and independently recorded operational and visual acceptance',()=>{
    const doc=pass();
    const ids=['relational-research','agent-study','staging-live-sms-delivery','staging-public-origin','staging-systemd-stability','real-device-visual-review'];
    doc.checks=doc.checks.filter((r:Row)=>!ids.includes(r.id));
    expect(evaluateEvidence(doc,SHA,'staging',now).blockers.map((r:Row)=>r.id)).toEqual(ids.slice(0,2));
    expect(evaluateEvidence(doc,SHA,'promotion',now).blockers.map((r:Row)=>r.id)).toEqual(ids);
  });
  it('requires separate exact integration review and independent staging and production layout evidence',()=>{
    const doc=pass();
    const ids=['exact-integration-review','staging-filesystem-layout','production-systemd-stability','production-filesystem-layout','production-public-origin'];
    doc.checks=doc.checks.filter((r:Row)=>!ids.includes(r.id));
    expect(evaluateEvidence(doc,SHA,'staging',now).blockers.map((r:Row)=>r.id)).toEqual(ids.slice(0,1));
    expect(evaluateEvidence(doc,SHA,'promotion',now).blockers.map((r:Row)=>r.id)).toEqual(ids.slice(0,2));
    expect(evaluateEvidence(doc,SHA,'announcement',now).blockers.map((r:Row)=>r.id)).toEqual(ids);
  });
  it('does not accept stale or staging-only evidence for production layout and HTTPS',()=>{
    const doc=pass();
    const row=doc.checks.find((r:Row)=>r.id==='production-filesystem-layout');
    row.observedAt='2026-12-11T00:00:00.000Z';
    expect(evaluateEvidence(doc,SHA,'announcement',now).blockers).toContainEqual({id:'production-filesystem-layout',environment:'production',status:'stale'});
    row.environment='staging';
    expect(()=>evaluateEvidence(doc,SHA,'announcement',now)).toThrow();
  });
  it('never equates a complete declared inventory with independent verification or approval',()=>{
    const r=evaluateEvidence(pass(),SHA,'announcement',now);
    expect(r.inventoryComplete).toBe(true);expect(r.verifiedExternally).toBe(false);expect(r.authorizationGranted).toBe(false);
  });
  it('requires exact SHA, expected environment, known IDs, and no duplicates or arbitrary fields',()=>{
    for(const mutate of [(d:any)=>{d.sha='b'.repeat(40)},(d:any)=>{d.checks[0].sha='b'.repeat(40)},(d:any)=>{d.checks[0].environment='production'},(d:any)=>{d.checks[0].id='other'},(d:any)=>{d.checks[1]=d.checks[0]},(d:any)=>{d.checks[0].extra='untrusted'},(d:any)=>{d.checks[0].observedAt='2026-12-14T00:00:00.000Z'}]){
      const doc=pass();mutate(doc);expect(()=>evaluateEvidence(doc,SHA,'announcement',now)).toThrow();
    }
  });
  it('does not let passing source checks substitute for staging/production or stale approval',()=>{
    const doc=pass();
    doc.checks.find((r:Row)=>r.id==='staging-backup-restore').status='fail';
    doc.checks.find((r:Row)=>r.id==='explicit-production-approval').observedAt='2026-12-11T00:00:00.000Z';
    expect(evaluateEvidence(doc,SHA,'staging',now).inventoryComplete).toBe(true);
    expect(evaluateEvidence(doc,SHA,'promotion',now).blockers).toEqual(expect.arrayContaining([{id:'staging-backup-restore',environment:'staging',status:'fail'},{id:'explicit-production-approval',environment:'owner',status:'stale'}]));
    doc.checks=doc.checks.filter((r:Row)=>r.id!=='production-health-sha');
    expect(evaluateEvidence(doc,SHA,'announcement',now).blockers).toContainEqual({id:'production-health-sha',environment:'production',status:'missing'});
  });
  it('supports read-only bounded local input, rejects deployment flags and oversized evidence',()=>{
    expect(parseArgs(['--template','--sha',SHA]).template).toBe(true);
    expect(()=>parseArgs(['--apply'])).toThrow();
    const folder=mkdtempSync(join(tmpdir(),'vahedchi-evidence-test-'));
    try{
      const file=join(folder,'sample.json');writeFileSync(file,JSON.stringify(makeEvidenceTemplate(SHA)));
      expect(readInventory(file).sha).toBe(SHA);
      writeFileSync(file,' '.repeat(65537));expect(()=>readInventory(file)).toThrow();
      expect(()=>readInventory(folder)).toThrow();
    }finally{rmSync(folder,{recursive:true,force:true});}
  });
});
