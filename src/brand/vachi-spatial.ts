/** Shared renderer-space transforms; x rotation precedes z rotation. */
export type XYZ=[number,number,number];
export function rotateModelPoint(p:XYZ,pitch:number,roll:number):XYZ{
  const c=Math.cos(pitch),s=Math.sin(pitch),y=p[1]*c-p[2]*s,z=p[1]*s+p[2]*c;
  const cr=Math.cos(roll),sr=Math.sin(roll);
  return [p[0]*cr-y*sr,p[0]*sr+y*cr,z];
}
/** Rotate both the attachment position and its orientation in the same frame. */
export function rotateAroundSpatialAnchor(point:XYZ,anchor:XYZ,pitch:number,roll:number):XYZ{
  const p=rotateModelPoint([point[0]-anchor[0],point[1]-anchor[1],point[2]-anchor[2]],pitch,roll);
  return [p[0]+anchor[0],p[1]+anchor[1],p[2]+anchor[2]];
}
/** Orient a long local Y axis exactly along a three-dimensional segment. */
export function segmentPose(a:XYZ,b:XYZ){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],planar=Math.hypot(x,y);
  return {center:[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2] as XYZ,length:Math.hypot(x,y,z),pitch:Math.atan2(z,planar),roll:Math.atan2(-x,y)};
}
export function blinkOpenness(time:number,rest:boolean,reduced:boolean):number{
  if(rest)return .13;
  if(reduced||!Number.isFinite(time))return 1;
  const phase=Math.max(0,time)%5.3;
  const d=Math.abs(phase-5.15);
  if(d>=.14)return 1;
  const x=1-d/.14;
  return 1-.87*x*x*(3-2*x);
}
export type SurfaceKind='fur'|'cloth'|'rubber'|'plastic'|'paper'|'eye';
export function surfaceFor(name:string):SurfaceKind{
  if(name.startsWith('stage-shadow'))return 'paper';
  if(name.startsWith('stage-book-'))return 'paper';
  if(name.startsWith('stage-'))return 'plastic';
  if(/^eye-lid/.test(name))return 'paper';
  if(/^(eye|nose)/.test(name))return 'eye';
  if(/^(headphone-pad|shoe-sole)/.test(name))return 'rubber';
  if(/^(shoe-toecap|shoe-accent)/.test(name))return 'rubber';
  if(/^(shoe-lace|shoe-stitch)/.test(name))return 'cloth';
  if(/^(hoodie-badge|drawstring-tip|strap-buckle|cargo-zipper|backpack-zip-pull)/.test(name))return 'plastic';
  if(/^(brow|smile|cheer-smile|signature-mouth|signature-tongue|signature-teeth|blush|ear-inset)/.test(name))return 'paper';
  if(/^(headphone|band|laptop|backpack-zip|coffee-lid|coffee-rim)/.test(name))return 'plastic';
  if(/^(shoe|shoe-panel)/.test(name))return 'rubber';
  if(/^(hood|pocket|strap|sleeve|forearm|elbow|wrist|leg|shin|knee|ankle-cuff|cargo|drawstring|backpack|coffee-sleeve)/.test(name))return 'cloth';
  if(/^(notebook|review|coffee-cup)/.test(name))return 'paper';
  return 'fur';
}
export const surfaceRoughness:Record<SurfaceKind,number>={fur:.79,cloth:.91,rubber:.73,plastic:.35,paper:.87,eye:.19};
