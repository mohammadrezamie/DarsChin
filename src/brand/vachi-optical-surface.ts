import type {Part,Vec3} from './pasho-model';
import type {VachiIndexedMesh} from './vachi-indexed-mesh';
import {rotateModelPoint} from './vachi-spatial';

export type OpticalFrame={center:Vec3;roll:number;scale:Vec3};
export function vachiOpticalFrame(part:Part,head:Part):OpticalFrame{
 return {center:rotateModelPoint(part.center.map((v,i)=>v-head.center[i]) as Vec3,0,-head.roll),roll:part.roll-head.roll,scale:part.scale};
}
export function vachiEyeAperture(eye:OpticalFrame,x:number,y:number):number{
 const d=rotateModelPoint([x-eye.center[0],y-eye.center[1],0],0,-eye.roll);
 const u=d[0]/eye.scale[0],v=d[1]/eye.scale[1];
 if(Math.abs(u)>=1)return 0;
 return Math.max(0,1-u*u-(v/(1-.55*u*u))**2);
}
/** The lens joins the skin with zero derivative at the aperture boundary.
 * No discontinuous jump from a floating ellipsoid to the underlying head. */
export function vachiScleraDepth(eye:OpticalFrame,x:number,y:number,skinDepth:number):number{
 const q=vachiEyeAperture(eye,x,y);
 return skinDepth-.009+.037*q*q*(3-2*q);
}
export function vachiOpticalRank(name:string):number{
 return /^eye-white/.test(name)?0:/^eye-iris/.test(name)?1:/^eye-?1$/.test(name)?2:3;
}
export function vachiOpticalDepth(eye:OpticalFrame,x:number,y:number,skinDepth:number,rank:number):number{
 const q=vachiEyeAperture(eye,x,y),t=Math.min(1,q/.20);
 return vachiScleraDepth(eye,x,y,skinDepth)+rank*.004*t*t*(3-2*t);
}
const SIDES=20,RADII=[.30,.60,.84,1] as const,COUNT=RADII.length*SIDES+2;
const ring=(r:number,j:number)=>1+r*SIDES+(j+SIDES)%SIDES;
const indices=(()=>{
 const out:number[]=[];
 for(let j=0;j<SIDES;j++){
  out.push(0,ring(0,j),ring(0,j+1));
  for(let r=1;r<RADII.length;r++){
   const a=ring(r-1,j),b=ring(r,j),c=ring(r,j+1),d=ring(r-1,j+1);
   out.push(a,b,c,a,c,d);
  }
  out.push(COUNT-1,ring(RADII.length-1,j+1),ring(RADII.length-1,j));
 }
 return new Uint16Array(out);
})();
export const vachiOpticalIndices=()=>indices;
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
/** Closed low-vertex patch with a curved front and buried rear cap.
 * Canonical part coordinates are retained so the iris pigment remains radial
 * and gaze/closure stay in the solved optical frame. Both renderers consume
 * identical vertices. Normals are accumulated once from the front triangles. */
export function buildVachiOpticalPatch(head:Part,part:Part,eyePart:Part,frontDepth:(x:number,y:number)=>number):VachiIndexedMesh{
 const eye=vachiOpticalFrame(eyePart,head),frame=vachiOpticalFrame(part,head),rank=vachiOpticalRank(part.name);
 const point=(u:number,v:number,back=false):Vec3=>{
  const y=rank===0?v*(1-.55*u*u):v;
  const d=rotateModelPoint([u*frame.scale[0],y*frame.scale[1],0],0,frame.roll);
  const x=d[0]+frame.center[0],hy=d[1]+frame.center[1];
  const skin=head.scale[2]*frontDepth(x/head.scale[0],hy/head.scale[1]);
  const z=back?skin-.03:vachiOpticalDepth(eye,x,hy,skin,rank);
  return [u,y,(z-frame.center[2])/frame.scale[2]];
 };
 return buildVachiSurfacePatch(point);
}

/** Shared closed topology for skull-following optical and muzzle details. */
export function buildVachiSurfacePatch(point:(u:number,v:number,back?:boolean)=>Vec3):VachiIndexedMesh{
 const pts:Vec3[]=[],normals:Vec3[]=Array.from({length:COUNT},()=>[0,0,0]);
 pts.push(point(0,0));
 for(const r of RADII)for(let j=0;j<SIDES;j++){const a=j*Math.PI*2/SIDES;pts.push(point(r*Math.cos(a),r*Math.sin(a)));}
 pts.push(point(0,0,true));
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(a===COUNT-1)continue;
  const n=cross(sub(pts[b],pts[a]),sub(pts[c],pts[a]));
  for(const k of [a,b,c])for(let j=0;j<3;j++)normals[k][j]+=n[j];
 }
 normals[COUNT-1]=[0,0,-1];
 const vertices=new Float32Array(COUNT*6);
 for(let i=0;i<COUNT;i++){const n=normals[i],d=Math.hypot(...n)||1;vertices.set([...pts[i],n[0]/d,n[1]/d,n[2]/d],i*6);}
 return {vertices,indices};
}
