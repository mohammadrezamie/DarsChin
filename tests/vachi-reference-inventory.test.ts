import {describe,it,expect} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir='docs/design/references/vachi/';
const manifest=JSON.parse(readFileSync(dir+'model-sheet-spec.json','utf8'));
describe('VACHI reference inventory and turnaround contract',()=>{
 it('preserves the committed preview bytes and distinguishes the primary and supplemental references',()=>{
  expect(manifest.authority).toBe('owner-supplied-hero-reference');
  expect(manifest.poseSheet).toBe('supplemental-generated-pose-study-not-model-sheet');
  for(const name of ['ownerPreview','generatedPosePreview']){
   const asset=manifest.assets[name];
   const b=readFileSync(dir+asset.path);
   expect(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')).toBe(asset.gitBlob);
   expect(b.toString('ascii',8,12)).toBe('WEBP');
  }
  for(const name of ['ownerOriginal','generatedPoseOriginal']){
   const asset=manifest.assets[name];
   const present=existsSync(dir+asset.path);
   expect(asset.committed).toBe(present);
   if(present){const b=readFileSync(dir+asset.path);expect(b.length).toBe(asset.bytes);expect(createHash('sha256').update(b).digest('hex')).toBe(asset.sha256);}
  }
 });
 it('requires neutral orthographic views without implying completed artwork or public controls',()=>{
  expect(manifest.status).toBe('awaiting-owner-authorized-reference-art');
  expect(manifest.projection).toBe('orthographic');
  expect(manifest.body.yawDegrees).toEqual([0,45,90,135,180,225,270,315]);
  expect(manifest.face.yawDegrees).toEqual([0,45,90,180,270,315]);
  for(const views of [manifest.body,manifest.face]){expect(views.pitchDegrees).toBe(0);expect(views.rollDegrees).toBe(0);expect(views.fixedScale).toBe(true);}
  expect(manifest.generationAuthorization).toBe('explicit-owner-request-only');
  expect(manifest.evidence.publicControls).toBe(false);
  expect(readFileSync('AGENTS.md','utf8')).toContain('OWN-NO-UNSOLICITED-IMAGE-GENERATION-20261214');
 });
});
