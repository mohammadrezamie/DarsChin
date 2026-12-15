import {describe,it,expect} from 'vitest';
import {buildMesh,pashoPose} from '../src/brand/pasho-model';
import {withVachiStage,VACHI_DECK_Y,isFixedVachiStagePart,vachiSceneLayer} from '../src/brand/vachi-stage';
describe('VACHI grounded scene and articulated legs',()=>{
  it('creates a closed bevelled disc with flat caps and bounded unit normals',()=>{
    for(const level of ['full','low'] as const){
      const mesh=buildMesh('disc',level);
      expect(mesh.length%18).toBe(0);
      expect(mesh.length).toBeGreaterThan(1000);
      expect(mesh.length).toBeLessThan(30000);
      for(let i=0;i<mesh.length;i+=6)expect(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])).toBeCloseTo(1,4);
      const ys=Array.from(mesh).filter((_,i)=>i%6===1);
      expect(Math.max(...ys)).toBe(1);expect(Math.min(...ys)).toBe(-1);
    }
  });
  it('keeps hero furniture independent from entrance travel and ordinary companion poses',()=>{
    const actor=pashoPose('welcome',1,true),scene=withVachiStage(actor,true);
    expect(withVachiStage(actor,false)).toBe(actor);
    expect(scene.slice(0,4).map(p=>p.name)).toEqual(['stage-base','stage-ring','stage-deck','stage-shadow']);
    const deck=scene.find(p=>p.name==='stage-deck')!;
    expect(deck.center[1]+deck.scale[1]).toBeCloseTo(VACHI_DECK_Y);
    expect(isFixedVachiStagePart(deck.name)).toBe(true);
    expect(isFixedVachiStagePart('stage-shadow')).toBe(false);
    expect(vachiSceneLayer(deck.name)).toBeLessThan(vachiSceneLayer('stage-shadow'));
    expect(vachiSceneLayer('stage-shadow')).toBeLessThan(vachiSceneLayer('shoe1'));
  });
  it('plants the sole during breathing and articulates the knee and eyes',()=>{
    const a=pashoPose('welcome',1.4),b=pashoPose('welcome',2.2);
    const sole=a.find(p=>p.name==='shoe-sole1')!;
    expect(sole.center[1]-sole.scale[1]).toBeCloseTo(VACHI_DECK_Y);
    expect(sole.center[1]).toBe(b.find(p=>p.name==='shoe-sole1')!.center[1]);
    expect(a.find(p=>p.name==='head')!.center[1]).not.toBe(b.find(p=>p.name==='head')!.center[1]);
    for(const name of ['leg1','shin1','knee1','eye-iris1','shoe-stitch1-0'])expect(a.some(p=>p.name===name)).toBe(true);
    expect(pashoPose('celebrate',1).find(p=>p.name==='shoe-sole1')!.center[1]).toBeGreaterThan(sole.center[1]);
  });
});
