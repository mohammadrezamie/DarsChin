import type {Vec3} from './pasho-model';
import {rotateModelPoint} from './vachi-spatial';

/** One local optical frame for both sides, all cues and both renderers.
 * Positive outer-corner elevation is intentional; the eye remains a volume
 * seated in the continuous muzzle/head surface, not a floating sticker. */
export const VACHI_PORTRAIT_EYE={x:.226,y:.665,halfWidth:.190,halfHeight:.147,tilt:.15,irisHalfHeight:.119} as const;
export function vachiPortraitEyeFrame(side:number,openness:number,gaze:readonly [number,number]){
 const open=Number.isFinite(openness)?Math.max(.13,Math.min(1,openness)):1;
 const roll=Math.sign(side)*VACHI_PORTRAIT_EYE.tilt;
 const x=Math.sign(side)*VACHI_PORTRAIT_EYE.x,y=VACHI_PORTRAIT_EYE.y;
 const gx=Number.isFinite(gaze[0])?Math.max(-1,Math.min(1,gaze[0])):0;
 const gy=Number.isFinite(gaze[1])?Math.max(-1,Math.min(1,gaze[1])):0;
 const point=(dx:number,dy:number):Vec3=>{
  const p=rotateModelPoint([dx,dy*open,0],0,roll);
  return [x+p[0],y+p[1],0];
 };
 // Iris travel is smaller near closure so highlights cannot escape a wink.
 const iris=point(gx*.018*open,gy*.014);
 const lid=point(0,.122);
 const glint=point(gx*.018*open-.020,gy*.014+.037);
 return {open,roll,iris,lid,glint};
}
