import type {Vec3,MeshKind} from './pasho-model';

export type VachiGroomKind='groom-ear'|'groom-lock'|'groom-cheek';
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit=(v:Vec3):Vec3=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d];};
const gaussian=(x:number,y:number)=>Math.exp(-x*x-y*y);
/** Original closed surface deformations, in the same local axes as the rig.
 * Ear relief is part of the shell. Forelock grooves follow the curved growth
 * direction, not a row of separate highlights. No hair simulation or assets. */
export function vachiGroomPoint(kind:VachiGroomKind,x:number,y:number,z:number):Vec3{
  const t=(y+1)*.5;
  if(kind==='groom-ear'){
    const front=Math.max(0,z),recess=.30*front*front*gaussian(x/.53,(y-.04)/.68);
    return [x*(.79-.45*y)+.055*t*t,y,z*(.85-.24*y)-recess-.09*t*t];
  }
  if(kind==='groom-lock'){
    const taper=.82-.52*y,depth=.76-.30*y;
    const wave=1+.065*Math.cos(12*x+4*y)*Math.max(0,z)*Math.max(0,1-y*y);
    return [x*taper+.49*t*t*t-.09*t,y,z*depth*wave-.34*t*t];
  }
  const taper=.76-.55*y;
  const groove=1+.050*Math.cos(13*x+5*y)*Math.max(0,1-y*y);
  return [x*taper+.18*t*t*t,y,z*(.64-.24*y)*groove-.15*t*t];
}
/** Inverse-transpose cofactor normal, computed only while constructing meshes. */
export function vachiGroomVertex(kind:VachiGroomKind,x:number,y:number,z:number):{p:Vec3;n:Vec3}{
  const h=1e-4,f=(a:number,b:number,c:number)=>vachiGroomPoint(kind,a,b,c);
  const dx=sub(f(x+h,y,z),f(x-h,y,z)),dy=sub(f(x,y+h,z),f(x,y-h,z)),dz=sub(f(x,y,z+h),f(x,y,z-h));
  const a=cross(dy,dz),b=cross(dz,dx),c=cross(dx,dy);
  return {p:f(x,y,z),n:unit([a[0]*x+b[0]*y+c[0]*z,a[1]*x+b[1]*y+c[1]*z,a[2]*x+b[2]*y+c[2]*z])};
}
/** Replace visible shell geometry without mutating solved pose attachments. */
export function vachiGroomMesh(name:string):MeshKind|undefined{
  if(/^ear-?1$/.test(name))return 'groom-ear';
  if(/^forelock[0-4]$/.test(name))return 'groom-lock';
  if(/^(signature-cheek-tuft-?1-[01]|cheek-tuft-?1)$/.test(name))return 'groom-cheek';
  return undefined;
}
export function isRedundantVachiGroomLayer(name:string){
  return /^(inner-ear-?1|ear-inset-?1|hair-highlight[0-4])$/.test(name);
}
