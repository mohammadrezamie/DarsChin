import type { PashoMood } from './pasho-state';

export type PashoPlacement = 'follow' | 'start' | 'end';
export type PashoDock = 'top' | 'middle' | 'bottom';
export function resolvePashoDock(placement:PashoPlacement, mood:PashoMood, progress:number):PashoDock {
  if(placement==='start')return 'top';
  if(placement==='end')return 'bottom';
  if(mood==='idle')return 'top';
  const p=Number.isFinite(progress)?Math.min(1,Math.max(0,progress)):0;
  return p<0.30?'top':p<0.70?'middle':'bottom';
}
export function smoothStep(value:number):number {
  const x=Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
  return x*x*(3-2*x);
}
export function arrivalTravel(time:number,reduced=false):number {
  if(reduced)return 0;
  return -0.22*(1-smoothStep(time/0.85));
}
export function walkCycle(time:number,reduced=false):{stride:number;lift:number;bob:number} {
  if(reduced||!Number.isFinite(time)||time<0||time>=0.85)return {stride:0,lift:0,bob:0};
  const amplitude=Math.pow(Math.sin(Math.PI*time/0.85),2);
  const phase=time*17;
  const swing=Math.cos(phase);
  return {stride:Math.sin(phase)*.16*amplitude,lift:Math.sign(swing)*swing*swing*.085*amplitude,bob:Math.sin(phase)**2*.032*amplitude};
}
export function railProgress(scrollTop:number,scrollHeight:number,viewportHeight:number):number {
  const range=scrollHeight-viewportHeight;
  return Number.isFinite(range)&&range>0&&Number.isFinite(scrollTop)?Math.min(1,Math.max(0,scrollTop/range)):0;
}
