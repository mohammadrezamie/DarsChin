import {pashoActivity,clampGaze,type PashoActivity,type Gaze} from './pasho-life';
import type {PashoMood} from './pasho-state';
import type {Part,Vec3} from './pasho-model';

export const VACHI_TRANSITION_SECONDS=.38;
export type ActivityTransition={from:PashoActivity;to:PashoActivity;weight:number};
const clamp=(x:number)=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
/** Quintic easing gives zero velocity and acceleration at both ends. */
export function vachiEase(value:number){
  const x=clamp(value);return x*x*x*(x*(x*6-15)+10);
}
export function activityTransition(mood:PashoMood,time:number,reduced=false):ActivityTransition{
  const t=Number.isFinite(time)?Math.max(0,time):0;
  const to=pashoActivity(mood,t,reduced);
  if(reduced||mood==='idle'||t===0)return {from:to,to,weight:1};
  let lo=Math.max(0,t-VACHI_TRANSITION_SECONDS),hi=t;
  const from=pashoActivity(mood,lo);
  if(from===to)return {from,to,weight:1};
  // Every existing activity lasts longer than the transition. Find its exact
  // boundary without a mutable playhead, making seeking and replay deterministic.
  for(let i=0;i<18;i++){
    const mid=(lo+hi)/2;
    if(pashoActivity(mood,mid)===to)hi=mid;else lo=mid;
  }
  return {from,to,weight:vachiEase((t-hi)/VACHI_TRANSITION_SECONDS)};
}
const lerp=(a:number,b:number,w:number)=>a+(b-a)*w;
function vec(a:Vec3,b:Vec3,w:number):Vec3{return [lerp(a[0],b[0],w),lerp(a[1],b[1],w),lerp(a[2],b[2],w)];}
function angle(a:number,b:number,w:number){
  return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*w;
}
function shrink(part:Part,w:number):Part{
  const size=Math.max(.001,w);
  return {...part,scale:part.scale.map(x=>x*size) as Vec3};
}
/** Persistent body parts interpolate by semantic name; outgoing/incoming props
 * shrink/grow without changing renderer contracts or using transparency. */
export function blendVachiParts(from:Part[],to:Part[],weight:number):Part[]{
  const w=clamp(weight);
  if(w>=1)return to;
  const before=new Map(from.map(p=>[p.name,p])),after=new Set(to.map(p=>p.name));
  const result=to.map(p=>{
    const old=before.get(p.name);
    if(!old||old.mesh!==p.mesh)return shrink(p,w);
    return {...p,center:vec(old.center,p.center,w),scale:vec(old.scale,p.scale,w),color:vec(old.color,p.color,w),roll:angle(old.roll,p.roll,w),pitch:angle(old.pitch,p.pitch,w)};
  });
  for(const p of from)if(!after.has(p.name))result.push(shrink(p,1-w));
  return result;
}
/** Frame-rate-independent local gaze smoothing. Never follows the global pointer. */
export function smoothVachiGaze(previous:Gaze,target:Gaze,dt:number):Gaze{
  const a=clampGaze(...previous),b=clampGaze(...target);
  const elapsed=Number.isFinite(dt)?Math.max(0,Math.min(.25,dt)):0;
  const w=1-Math.exp(-elapsed*9);
  return clampGaze(lerp(a[0],b[0],w),lerp(a[1],b[1],w));
}
