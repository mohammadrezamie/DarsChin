import {describe,it,expect} from 'vitest';
import {pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {VACHI_PORTRAIT_DETAIL_LIMIT,withVachiPortraitDetail} from '../src/brand/vachi-portrait-detail';
import {rotateModelPoint,surfaceFor} from '../src/brand/vachi-spatial';
import {VACHI_DECK_Y} from '../src/brand/vachi-stage';
describe('VACHI portrait details',()=>{
  it('keeps detail bounded, unique, finite and exclusive to the signature portrait',()=>{
    for(const t of [0,.5,1.3,4,7.8,12]){
      const pose=pashoHeroPose('welcome',t);
      const extras=pose.filter(p=>/^(eye-secondary-glint|shoe-welt|shoe-heel-tab|shoe-tongue|shoe-stitch-cross|cargo-flap|cargo-zipper|headphone-edge|headphone-accent|strap-stitch|strap-buckle-inset|wrist-rib|backpack-handle|backpack-pocket-flap|backpack-zip-pull|pocket-welt|hoodie-hem-seam)/.test(p.name));
      expect(extras).toHaveLength(31);
      expect(extras.length).toBeLessThanOrEqual(VACHI_PORTRAIT_DETAIL_LIMIT);
      expect(new Set(pose.map(p=>p.name)).size).toBe(pose.length);
      expect(extras.every(p=>p.center.every(Number.isFinite)&&p.scale.every(v=>Number.isFinite(v)&&v>0))).toBe(true);
      for(const mood of ['thinking','guide','review','celebrate','idle'] as const)expect(pashoHeroPose(mood,t)).toEqual(pashoPose(mood,t));
      expect(pashoPose('welcome',t).some(p=>p.name==='shoe-welt1')).toBe(false);
    }
    expect(withVachiPortraitDetail([])).toEqual([]);
  });
  it('anchors details to solved feet and cargo pockets',()=>{
    for(const t of [0,.7,1.6,8])for(const s of [-1,1]){
      const pose=pashoHeroPose('welcome',t),shoe=pose.find(p=>p.name==='shoe'+s)!,welt=pose.find(p=>p.name==='shoe-welt'+s)!,pocket=pose.find(p=>p.name==='cargo-pocket'+s)!,flap=pose.find(p=>p.name==='cargo-flap'+s)!;
      const d=rotateModelPoint([0,.067,.042],pocket.pitch,pocket.roll);
      expect(flap.center).toEqual(pocket.center.map((v,i)=>v+d[i]));
      expect(welt.center[1]-shoe.center[1]).toBeCloseTo(-.055);
      expect(welt.center[1]-welt.scale[1]).toBeGreaterThan(VACHI_DECK_Y);
      expect(surfaceFor('cargo-zipper'+s)).toBe('plastic');
    }
  });
  it('preserves reduced motion and scales catchlights with eyelid motion',()=>{
    expect(pashoHeroPose('welcome',1,true)).toEqual(pashoHeroPose('welcome',90,true,[1,-1]));
    for(const t of [0,2,7.9])for(const s of [-1,1]){
      const pose=pashoHeroPose('welcome',t),iris=pose.find(p=>p.name==='eye-iris'+s)!,glint=pose.find(p=>p.name==='eye-secondary-glint'+s)!;
      expect(glint.scale[1]/iris.scale[1]).toBeCloseTo(.012/.119);
    }
  });
});

it('anchors the new cuff rib in each solved wrist frame throughout every greeting pose',()=>{
 for(const t of [0,.5,1.3,4,8])for(const side of [-1,1]){
  const pose=pashoHeroPose('welcome',t),wrist=pose.find(p=>p.name==='wrist'+side)!,rib=pose.find(p=>p.name==='wrist-rib'+side)!;
  const offset=rotateModelPoint([0,.019,0],wrist.pitch,wrist.roll);
  expect(rib.center).toEqual(wrist.center.map((v,i)=>v+offset[i]));
  expect(rib.mesh).toBe('disc');expect(rib.roll).toBe(wrist.roll);
  expect(surfaceFor(rib.name)).toBe('cloth');
 }
});
