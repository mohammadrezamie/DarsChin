import {describe,it,expect} from 'vitest';
import {pashoModelSheetPose,pashoProductPose,vachiReviewPose} from '../src/brand/pasho-model';
import {vachiModelSheetAngles,vachiModelSheetCamera,vachiProjectPoint} from '../src/brand/vachi-camera';
describe('VACHI real model construction views',()=>{
 it('uses a depth-independent square-unit orthographic projection and fixed camera',()=>{
  for(const view of ['body','head'] as const){
   const f=vachiModelSheetCamera(view);
   expect(f.pitch).toBe(0);
   expect(vachiProjectPoint([.2,f.focusY+.2,0],0,1,f)).toEqual(vachiProjectPoint([.2,f.focusY+.2,1],99,1,f));
   const [x,y]=vachiProjectPoint([.2,f.focusY+.2,.4],0,2,f);
   expect(x*2).toBeCloseTo(y,8);
  }
  expect(vachiModelSheetAngles.body).toHaveLength(8);
  expect(vachiModelSheetAngles.head).toHaveLength(6);
 });
 it('keeps a neutral posed shared character and fixed accessory identity across task cues',()=>{
  const rest=pashoModelSheetPose();
  expect(rest).toEqual(pashoModelSheetPose());
  expect(rest.find(p=>p.name==='paw-1')!.center[0]).toBeLessThan(-.5);
  expect(rest.find(p=>p.name==='paw1')!.center[0]).toBeGreaterThan(.5);
  const names=rest.map(p=>p.name);
  const gestures=new Set<string>();
  for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const){
   const pose=pashoProductPose(mood,4,true);
   expect(pose.map(p=>p.name)).toEqual(names);
   for(const name of ['head','backpack','tail','hoodie','shoe1','headphone1','eye-iris1']){
    const a=pose.find(p=>p.name===name)!,b=rest.find(p=>p.name===name)!;
    expect(a.mesh).toBe(b.mesh);expect(a.color).toEqual(b.color);
   }
   gestures.add(JSON.stringify(pose.filter(p=>/^paw/.test(p.name)).map(p=>p.center)));
  }
  expect(gestures.size).toBe(6);
 });
});

it('separates deterministic cue and wink review from the neutral construction pose',()=>{
 const neutral=pashoModelSheetPose();
 for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const){
  expect(vachiReviewPose('body',mood,3,false,[1,1])).toEqual(neutral);
  expect(vachiReviewPose('head',mood,3,false,[1,1])).toEqual(neutral);
  expect(vachiReviewPose('expression',mood,3,false,[1,1])).toEqual(pashoProductPose(mood,3,false,[1,1]));
 }
 expect(vachiModelSheetCamera('expression')).toEqual(vachiModelSheetCamera('head'));
 const wink=vachiReviewPose('expression','welcome',1.1,false);
 expect(wink.find(p=>p.name==='eye-white1')!.scale[1]).toBeLessThan(wink.find(p=>p.name==='eye-white-1')!.scale[1]);
});
