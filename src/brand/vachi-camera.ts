import {arrivalTravel} from './pasho-motion';
import type {PashoMood} from './pasho-state';

/** Local bounded hero framing shared by both render paths. */
export const VACHI_STUDIO_PITCH=.115;
export const vachiCameraPresets={
  full:{pitch:VACHI_STUDIO_PITCH,zoom:1,focusY:0},
  portrait:{pitch:.025,zoom:1.55,focusY:.48},
  elevated:{pitch:.36,zoom:.90,focusY:0},
} as const;
export type VachiCameraPreset=keyof typeof vachiCameraPresets;
export type VachiCameraFrame={pitch:number;zoom:number;focusY:number;orthographic?:boolean};
const ordinaryFrame:VachiCameraFrame={pitch:0,zoom:1,focusY:0};
export const vachiCameraKeys=['full','portrait','elevated'] as const;
export function vachiCameraFrame(studio:boolean,preset:VachiCameraPreset='full'):VachiCameraFrame{
  return studio?vachiCameraPresets[preset]??vachiCameraPresets.full:ordinaryFrame;
}
export function vachiProjectPoint(point:readonly [number,number,number],travel:number,aspect:number,frame:VachiCameraFrame):[number,number]{
  const [x,y,z]=point;
  if(frame.orthographic)return [x*frame.zoom/aspect,(y-frame.focusY)*frame.zoom];
  const f=1/(1-z*.1);
  return [(x*f+travel)*frame.zoom/(1.65*Math.max(1,aspect)),(y*f-.1-frame.focusY)*frame.zoom*Math.min(1,aspect)/1.82];
}

/** Internal construction-camera presets, deliberately absent from customer controls. */
export type VachiModelSheetView='body'|'head'|'expression';
export const vachiModelSheetAngles={body:[0,45,90,135,180,225,270,315],head:[0,45,90,180,270,315]} as const;
export function vachiModelSheetCamera(view:VachiModelSheetView):VachiCameraFrame{
  return view==='body'?{pitch:0,zoom:2/3.65,focusY:.12,orthographic:true}:{pitch:0,zoom:2/1.82,focusY:.88,orthographic:true};
}

/** One framing and lighting decision for both renderer backends. Construction
 * captures opt out of every live studio effect even if invoked with stage on. */
export function resolveVachiDrawFrame({mood,time,reduced,stage,preset,productPresentation,review}:{
  mood:PashoMood;time:number;reduced:boolean;stage:boolean;preset:VachiCameraPreset;
  productPresentation:boolean;review?:VachiModelSheetView;
}){
  const studio=stage&&!review;
  const portrait=Boolean(review)||studio&&(mood==='welcome'||productPresentation);
  const camera=review?vachiModelSheetCamera(review):vachiCameraFrame(studio,preset);
  const travel=review?0:arrivalTravel(time,reduced||mood==='idle'||mood==='celebrate'||portrait);
  return {studio,portrait,camera,travel};
}
