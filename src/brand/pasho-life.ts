import type { PashoMood } from './pasho-state';

export type PashoActivity = 'arrival' | 'wave' | 'study' | 'coffee' | 'laptop' | 'rest' | 'idle' | 'point' | 'inspect' | 'celebrate' | 'signature';
export type Gaze = readonly [number, number];
export const centeredGaze: Gaze = [0,0];
export function clampGaze(x:number,y:number): Gaze {
  const clamp=(n:number)=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
  return [clamp(x),clamp(y)];
}
/** Decorative local-time life cycle; never changes the actual academic cue. */
export function pashoActivity(mood:PashoMood,time:number,reduced=false):PashoActivity {
  if(mood==='idle')return 'idle'; // Quiet manager mode.
  if(mood==='celebrate'&&(reduced||!Number.isFinite(time)||time<3.2))return 'celebrate';
  if(reduced)return mood==='guide'?'point':mood==='review'?'inspect':mood==='thinking'?'study':'wave';
  const t=Number.isFinite(time)?Math.max(0,time):0;
  if(t<0.85)return 'arrival';
  if(mood==='welcome'&&t<4)return 'wave';
  if(mood==='guide'&&t<7)return 'point';
  if(mood==='review'&&t<7)return 'inspect';
  const phase=(t-(mood==='welcome'?4:mood==='guide'||mood==='review'?7:0.85))%32;
  if(phase<12)return 'study';
  if(phase<18)return 'coffee';
  if(phase<27)return 'laptop';
  return 'rest';
}
