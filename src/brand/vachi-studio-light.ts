import type {Vec3} from './pasho-model';
import {rotateModelPoint} from './vachi-spatial';
import {vachiCameraFrame,type VachiCameraPreset} from './vachi-camera';
export {VACHI_STUDIO_PITCH} from './vachi-camera';

/** The portrait camera looks gently down toward the real podium. Both
 * renderers use the same angle; the ordinary companion keeps its old camera. */
export function vachiCameraPoint(point:Vec3,yaw:number,studio:boolean,preset:VachiCameraPreset='full'):Vec3{
  return vachiCameraPointAtPitch(point,yaw,vachiCameraFrame(studio,preset).pitch);
}
/** Apply the already selected frame exactly once to positions and normals. */
export function vachiCameraPointAtPitch(point:Vec3,yaw:number,pitch:number):Vec3{
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const turned:Vec3=[c*point[0]+s*point[2],point[1],-s*point[0]+c*point[2]];
  return pitch===0?turned:rotateModelPoint(turned,pitch,0);
}
export function vachiStageEmission(name:string,studio:boolean){
  if(!studio)return 0;
  if(name==='stage-ring')return .36;
  if(name==='stage-light-trim')return .62;
  return 0;
}
const normalize=(p:Vec3):Vec3=>{const n=Math.hypot(...p)||1;return [p[0]/n,p[1]/n,p[2]/n];};
const warm=normalize([-1,.3,-.25]),cool=normalize([1,.25,-.35]);
const dot=(a:Vec3,b:Vec3)=>Math.max(0,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);
/** Hue-preserving shoulder for bright studio materials. Keep ordinary lighting
 * and fully emissive brand colors independent of this display-space finish. */
export function vachiSoftHighlight(color:Vec3):Vec3{
  const peak=Math.max(...color);
  if(peak<=.82)return color;
  const mapped=.82+.18*(1-Math.exp(-(peak-.82)/.18));
  return color.map(v=>v*mapped/peak) as Vec3;
}
/** Artist-directed edge lights and ground bounce. Values are in the same
 * normalized display-space approximation as the existing renderer.
 * This is not a physically based light transport or bloom implementation. */
export function vachiStudioFinish(normal:Vec3,base:Vec3,lit:Vec3,studio:boolean,emission=0):Vec3{
  if(!studio)return lit;
  const n=normalize(normal),edge=Math.pow(1-Math.max(0,n[2]),2);
  const w=edge*dot(n,warm)*.20,c=edge*dot(n,cool)*.19;
  const bounce=Math.max(0,-n[1])*.075;
  const e=Number.isFinite(emission)?Math.max(0,Math.min(1,emission)):0;
  const illuminated=lit.map((value,i)=>{
    const tint=[1,.52,.19][i]*w+[.25,.95,1][i]*c+[.26,.70,.74][i]*bounce;
    return value+tint*(.4+.6*base[i]);
  }) as Vec3;
  const mapped=vachiSoftHighlight(illuminated);
  return mapped.map((v,i)=>Math.max(0,Math.min(1,v*(1-e)+base[i]*e))) as Vec3;
}
