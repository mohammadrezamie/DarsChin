import type {PashoActivity,Gaze} from './pasho-life';
import type {XYZ} from './vachi-spatial';
import {rotateAroundSpatialAnchor} from './vachi-spatial';
/** A small coherent head tilt, shared by every facial part. No head tracking beyond local gaze. */
export function vachiHeadRoll(time:number,activity:PashoActivity,gaze:Gaze,reduced:boolean){
  if(reduced||activity==='idle')return 0;
  const t=Number.isFinite(time)?Math.max(0,time):0;
  const x=Number.isFinite(gaze[0])?Math.max(-1,Math.min(1,gaze[0])):0;
  const curious=activity==='inspect'?.055:activity==='point'?-.035:0;
  return curious+x*.055+Math.sin(t*1.65)*.027;
}
export function articulateVachiHead<T extends {center:XYZ;roll:number}>(parts:T[],start:number,anchor:XYZ,angle:number){
  for(let i=start;i<parts.length;i++){
    const p=parts[i];parts[i]={...p,center:rotateAroundSpatialAnchor(p.center,anchor,0,angle),roll:p.roll+angle};
  }
}

/** Reference expression: one eye winks on arrival and occasionally afterward.
 * Reduced motion keeps a static portrait; ordinary activity blinks are unchanged. */
export function vachiSignatureWink(time:number,reduced:boolean){
  if(reduced)return .14;
  const phase=(Number.isFinite(time)?Math.max(0,time):0)%8;
  const t=phase<.65?0:phase<1.10?(phase-.65)/.45:phase<7.55?1:(8-phase)/.45;
  const x=Math.max(0,Math.min(1,t));
  return .14+.86*x*x*(3-2*x);
}
