import {describe,it,expect} from 'vitest';
import {pashoModelSheetPose,pashoProductPose,vachiReviewPose} from '../src/brand/pasho-model';
import {vachiModelSheetAngles,vachiModelSheetCamera,vachiProjectPoint} from '../src/brand/vachi-camera';
import {vachiExpressionProfile} from '../src/brand/vachi-expression';
import {vachiSilhouetteFromAlpha,vachiSilhouetteEdgeDelta} from '../scripts/vachi-model-sheet-metrics.mjs';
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

it('measures occupied alpha bounds with matching top-down and bottom-up framebuffer coordinates',()=>{
 const width=8,height=6,rgba=new Uint8Array(width*height*4);
 const pixel=(x:number,y:number,a:number)=>{rgba[(y*width+x)*4+3]=a;};
 expect(vachiSilhouetteFromAlpha(rgba,width,height)).toBeNull();
 pixel(2,1,255);pixel(5,3,128);pixel(0,0,63);
 const top=vachiSilhouetteFromAlpha(rgba,width,height)!;
 expect(top.bounds).toEqual({left:2/8,top:1/6,right:6/8,bottom:4/6});
 expect(top.coverage).toBeCloseTo(2/48);
 expect(top.minMargin).toBeCloseTo(1/6);
 const reversed=new Uint8Array(rgba.length);
 for(let y=0;y<height;y++)reversed.set(rgba.subarray(y*width*4,(y+1)*width*4),(height-y-1)*width*4);
 const gpu=vachiSilhouetteFromAlpha(reversed,width,height,true)!;
 expect(gpu).toEqual(top);
 expect(vachiSilhouetteEdgeDelta(top,gpu)).toBe(0);
 pixel(0,0,255);const clipped=vachiSilhouetteFromAlpha(rgba,width,height)!;
 expect(clipped.minMargin).toBe(0);
 expect(vachiSilhouetteEdgeDelta(top,clipped)).toBeCloseTo(.25);
 expect(()=>vachiSilhouetteFromAlpha(rgba,width+1,height)).toThrow();
});

it('gives every cue a distinct still facial rig while preserving the same identity and reduced-motion contract',()=>{
 const cues=['idle','welcome','guide','thinking','review','celebrate'] as const;
 const faceNames=/^(eye-white|eye-iris|brow|signature-mouth|signature-teeth|signature-tongue)/;
 const signatures=new Set<string>();
 for(const cue of cues){
  const profile=vachiExpressionProfile(cue);
  expect(profile.eyeOpen).toBeGreaterThanOrEqual(.8);
  expect(profile.eyeOpen).toBeLessThanOrEqual(1);
  expect(profile.mouthHeight).toBeGreaterThan(profile.teethHeight+profile.tongueHeight);
  const a=pashoProductPose(cue,0,true),b=pashoProductPose(cue,200,true,[1,-1]);
  expect(a).toEqual(b);
  signatures.add(JSON.stringify(a.filter(p=>faceNames.test(p.name)).map(p=>[p.name,p.center,p.scale,p.roll])));
  expect(a.find(p=>p.name==='head')?.scale).toEqual(pashoModelSheetPose().find(p=>p.name==='head')?.scale);
  expect(a.find(p=>p.name==='eye-iris1')?.color).toEqual(pashoModelSheetPose().find(p=>p.name==='eye-iris1')?.color);
 }
 expect(signatures.size).toBe(cues.length);
 expect(vachiExpressionProfile('celebrate').mouthHeight).toBeGreaterThan(vachiExpressionProfile('welcome').mouthHeight);
 expect(vachiExpressionProfile('review').browAsymmetry).toBeGreaterThan(vachiExpressionProfile('idle').browAsymmetry);
 const wink=pashoProductPose('welcome',1.1,false);
 expect(wink.find(p=>p.name==='eye-white1')!.scale[1]).toBeLessThan(wink.find(p=>p.name==='eye-white-1')!.scale[1]);
});
