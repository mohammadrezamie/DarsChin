import type { PashoActivity } from './pasho-life';

export type Point3 = [number,number,number];
export type SecondaryMotion = { hair:number; ear:number; tail:number; cord:number; brow:number; cheek:number };
/** Analytic, deterministic overlapping action. No mutable simulation state, network or tracking. */
export function secondaryMotion(time:number,activity:PashoActivity,reduced=false):SecondaryMotion{
  if(reduced||activity==='idle')return {hair:0,ear:0,tail:0,cord:0,brow:0,cheek:0};
  const t=Number.isFinite(time)?Math.max(0,time):0;
  const arrival=activity==='arrival'?Math.sin(Math.PI*Math.min(1,t/.85)):0;
  const energy=activity==='rest'?.32:activity==='wave'||activity==='celebrate'?1.18:1;
  const pulse=(frequency:number,phase:number)=>Math.sin(t*frequency+phase);
  return {
    hair:energy*(.065*pulse(2.5,0)+.025*pulse(5.1,.45))+.16*arrival*pulse(17,-.6),
    ear:energy*.045*pulse(1.6,.7)+.09*arrival*pulse(17,-.9),
    tail:energy*.12*pulse(1.8,-.4)+.09*arrival*pulse(12,-.9),
    cord:energy*.045*pulse(2.7,-.9)+.11*arrival*pulse(17,-1.2),
    brow:(activity==='inspect'?.09:activity==='wave'||activity==='celebrate'?.045:0)+.02*energy*pulse(2.1,0),
    cheek:energy*.008*pulse(2.3,.5),
  };
}
/** Rotate in the model plane about an attachment point, not the mesh centre. */
export function rotateAroundAnchor(point:Point3,anchor:Point3,angle:number):Point3{
  const c=Math.cos(angle),s=Math.sin(angle),x=point[0]-anchor[0],y=point[1]-anchor[1];
  return [anchor[0]+c*x-s*y,anchor[1]+s*x+c*y,point[2]];
}
