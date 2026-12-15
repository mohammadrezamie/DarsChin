import type {Part,Vec3} from './pasho-model';
import {buildVachiSurfacePatch,vachiOpticalFrame,type OpticalFrame} from './vachi-optical-surface';
import {rotateModelPoint} from './vachi-spatial';

const smooth=(q:number)=>{const t=Math.max(0,Math.min(1,q));return t*t*(3-2*t);};
const noseWidth=(v:number)=>.86+.14*v;
// Lift the corners into the cheek instead of drawing a flat dark oval.
const smileLift=(u:number)=>.32*u*u-.12;
const toHead=(frame:OpticalFrame,u:number,v:number):Vec3=>{
 const p=rotateModelPoint([u*frame.scale[0],v*frame.scale[1],0],0,frame.roll);
 return [p[0]+frame.center[0],p[1]+frame.center[1],0];
};
function fromHead(frame:OpticalFrame,x:number,y:number):Vec3{
 const p=rotateModelPoint([x-frame.center[0],y-frame.center[1],0],0,-frame.roll);
 return [p[0]/frame.scale[0],p[1]/frame.scale[1],0];
}
/** Mouth aperture and nose are closed shallow surfaces in the actual muzzle
 * frame. Positive depth faces the viewer in head-local space. */
export function vachiMouthRelief(u:number,v:number):number{
 const q=1-u*u-(v-smileLift(u))**2;
 return -.003+.017*smooth(q);
}
export function vachiNoseRelief(u:number,v:number):number{
 const q=1-(u/noseWidth(v))**2-v*v;
 return -.004+.039*smooth(q);
}
export function vachiMuzzleRank(name:string):number{
 return name==='signature-mouth'||name==='nose'?0:1;
}
/** Use one existing indexed topology. Mouth/teeth/tongue follow the same
 * curved surface; the smaller internal accents are constrained in mouth
 * coordinates, not floating at a constant world z. Nose and catchlight share
 * a rounded triangular nasal pad. Keep the solved canonical Part transforms. */
export function buildVachiMuzzlePatch(head:Part,part:Part,basePart:Part,frontDepth:(x:number,y:number)=>number){
 const frame=vachiOpticalFrame(part,head),base=vachiOpticalFrame(basePart,head);
 const nose=basePart.name==='nose',rank=vachiMuzzleRank(part.name);
 return buildVachiSurfacePatch((u,v,back=false)=>{
  let bu=u,bv=v;
  if(rank===0){
   if(nose)bu=u*noseWidth(v);else bv=v+smileLift(u);
  }else if(nose){
   bu=-.22+u*.20;bv=.23+v*.16;
  }else{
   const width=Math.min(.68,frame.scale[0]/base.scale[0]);
   const height=Math.min(.30,frame.scale[1]/base.scale[1]);
   bu=u*width;
   bv=(part.name==='signature-teeth'?.33:-.40)+v*height+smileLift(bu);
  }
  const [x,y]=toHead(base,bu,bv);
  const local=fromHead(frame,x,y);
  const skin=head.scale[2]*frontDepth(x/head.scale[0],y/head.scale[1]);
  const relief=nose?vachiNoseRelief(bu,bv):vachiMouthRelief(bu,bv);
  const depth=back?skin-.03:skin+relief+rank*.004;
  return [local[0],local[1],(depth-frame.center[2])/frame.scale[2]];
 });
}
