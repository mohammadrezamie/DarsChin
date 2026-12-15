import type {PashoActivity,Gaze} from './pasho-life';
import type {PashoMood} from './pasho-state';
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

/** One brief friendly wink during the greeting, not a permanently closed eye.
 * The still portrait and the end of the greeting use two relaxed open eyes. */
export function vachiSignatureWink(time:number,reduced:boolean){
  if(reduced)return 1;
  const phase=(Number.isFinite(time)?Math.max(0,time):0)%8;
  const distance=Math.abs(phase-1.10);
  const x=Math.max(0,Math.min(1,distance/.34));
  return .14+.86*x*x*(3-2*x);
}

/** One shared facial rig, six bounded task cues. These are geometric
 * design parameters, not inferred student emotion or academic outcomes.
 * Reduced motion keeps the meaningful still expression. */
export type VachiExpressionProfile={
 eyeOpen:number;browLift:number;browAsymmetry:number;browTilt:number;
 mouthWidth:number;mouthHeight:number;teethWidth:number;teethHeight:number;
 tongueWidth:number;tongueHeight:number;
};
const profiles:Readonly<Record<PashoMood,VachiExpressionProfile>>={
 idle:     {eyeOpen:.98,browLift:0,browAsymmetry:0,browTilt:.08,mouthWidth:.164,mouthHeight:.029,teethWidth:.025,teethHeight:.004,tongueWidth:.012,tongueHeight:.004},
 welcome:  {eyeOpen:1,browLift:.010,browAsymmetry:.007,browTilt:.12,mouthWidth:.180,mouthHeight:.056,teethWidth:.085,teethHeight:.014,tongueWidth:.044,tongueHeight:.014},
 guide:    {eyeOpen:1,browLift:.022,browAsymmetry:0,browTilt:.06,mouthWidth:.173,mouthHeight:.044,teethWidth:.065,teethHeight:.010,tongueWidth:.028,tongueHeight:.009},
 thinking: {eyeOpen:.86,browLift:.005,browAsymmetry:.026,browTilt:-.035,mouthWidth:.140,mouthHeight:.026,teethWidth:.025,teethHeight:.004,tongueWidth:.012,tongueHeight:.004},
 review:   {eyeOpen:.93,browLift:.015,browAsymmetry:.034,browTilt:-.075,mouthWidth:.151,mouthHeight:.023,teethWidth:.025,teethHeight:.004,tongueWidth:.012,tongueHeight:.004},
 celebrate:{eyeOpen:.88,browLift:.032,browAsymmetry:.003,browTilt:.13,mouthWidth:.191,mouthHeight:.075,teethWidth:.095,teethHeight:.017,tongueWidth:.055,tongueHeight:.019},
};
export function vachiExpressionProfile(mood:PashoMood):VachiExpressionProfile{return {...profiles[mood]};}
