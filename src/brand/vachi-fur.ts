import type {Part,Vec3} from './pasho-model';
import {vachiFaceVertex} from './vachi-face';
export type VachiFurKind='tail-fur'|'face-fur';
type Quality='full'|'low';
type Vertex={p:Vec3;n:Vec3};
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a:Vec3,s:number):Vec3=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec3):Vec3=>mul(a,1/(Math.hypot(...a)||1));
const golden=Math.PI*(3-Math.sqrt(5));
const fract=(x:number)=>x-Math.floor(x);
/** Undercoat and the static groom share this swept surface. Endpoints remain fixed. */
export function vachiTailVertex(x:number,y:number,z:number):Vertex{
  const fy=.94+.15*x+.18*(1-x*x),fz=.94+.12*x+.12*(1-x*x);
  // Extra sweep toward the pale tip, with zero displacement at root and tip.
  const lift=-.19*x*(1-x*x)*(1-x*x);
  const bend=.22*(1-x*x)+.13*(1-x*x)*(1-x)+lift;
  const dy=.15-.36*x,dz=.12-.24*x,db=-.44*x+.13*(3*x*x-2*x-1)-.19*(1-x*x)*(1-5*x*x);
  return {p:[x,y*fy+bend,z*fz],n:unit([x-y*(y*dy+db)/fy-z*z*dz/fz,y/fy,z/fz])};
}
// Eight triangles per closed tuft instead of four; halve the deterministic
// sampling ceiling so the maximum triangle stream cannot grow.
export const VACHI_FUR_SAMPLE_LIMIT={full:{'tail-fur':160,'face-fur':320},low:{'tail-fur':56,'face-fur':112}} as const;
export const VACHI_FUR_TRIANGLES_PER_ANCHOR=8;
export type VachiFurAnchor={point:Vec3;normal:Vec3;flow:Vec3;length:number;width:number;height:number};
/** Deterministic local surface samples. Restrict facial clumps to cheeks, away from eyes and mouth. */
export function vachiFurAnchors(kind:VachiFurKind,quality:Quality):VachiFurAnchor[]{
  const total=VACHI_FUR_SAMPLE_LIMIT[quality][kind],out:VachiFurAnchor[]=[];
  for(let i=0;i<total;i++){
    const y=1-2*(i+.5)/total,r=Math.sqrt(Math.max(0,1-y*y)),angle=i*golden,x=r*Math.cos(angle),z=r*Math.sin(angle);
    const tail=kind==='tail-fur';
    if(tail?Math.abs(x)>.94:(Math.abs(x)<.40||y>-.13||y<-.74||z<.12))continue;
    const vertex=tail?vachiTailVertex(x,y,z):vachiFaceVertex(x,y,z);
    const desired:Vec3=tail?[-1,.32+.24*Math.max(0,-x),-.08*z]:[Math.sign(x),-.18-.16*Math.abs(x),.06];
    const projected=add(desired,mul(vertex.n,-dot(desired,vertex.n)));
    if(Math.hypot(...projected)<.08)continue;
    const jitter=fract(Math.sin((i+1)*127.1)*43758.5453);
    // Keep tips low and swept, with root/edge overlap under the continuous
    // coat. Subtle side variation follows the same tangent frame.
    const flow=unit(add(unit(projected),mul(unit(cross(vertex.n,projected)),(jitter-.5)*.24)));
    out.push({point:vertex.p,normal:vertex.n,flow,length:(tail?.128:.066)*(1+.25*jitter),width:(tail?.042:.024)*(1+.25*jitter),height:(tail?.016:.011)*(1+.3*jitter)});
  }
  return out;
}
/** Six shared vertices form a closed, leaf-like tuft. Four smooth upper
 * facets and four buried lower facets taper to a low forward tip instead
 * of a raised tetrahedral spike. All points stay in the solved tangent frame. */
export function vachiFurClump(a:VachiFurAnchor):{vertices:Vertex[];indices:readonly number[]}{
 const side=unit(cross(a.normal,a.flow));
 const p=(along:number,across:number,relief:number)=>add(add(add(a.point,mul(a.flow,a.length*along)),mul(side,a.width*across)),mul(a.normal,relief));
 const n=(along:number,across:number)=>unit(add(add(a.normal,mul(a.flow,along)),mul(side,across)));
 const vertices:Vertex[]=[
  {p:p(-.12,0,-.013),n:n(-.10,0)},
  {p:p(.25,1,-.008),n:n(0,.18)},
  {p:p(1,0,-.002),n:n(.10,0)},
  {p:p(.25,-1,-.008),n:n(0,-.18)},
  {p:p(.33,0,a.height),n:n(-.04,0)},
  {p:p(.30,0,-.026),n:mul(a.normal,-1)},
 ];
 return {vertices,indices:[0,4,1,1,4,2,2,4,3,3,4,0,0,1,5,1,2,5,2,3,5,3,0,5]};
}
export function buildVachiFur(kind:VachiFurKind,quality:Quality):Float32Array{
 const out:number[]=[];
 for(const a of vachiFurAnchors(kind,quality)){
  const {vertices,indices}=vachiFurClump(a);
  for(const i of indices){const v=vertices[i];out.push(...v.p,...v.n);}
 }
 return new Float32Array(out);
}
/** Draw-only meshes share the exact solved parent frame; no changes to canonical poses. */
export function withVachiFur<T extends Part>(parts:T[],portrait:boolean):T[]{
  if(!portrait)return parts;
  return parts.flatMap(p=>{
    if(p.name==='tail'&&p.mesh==='plush-tail')return [p,{...p,name:'tail-fur',mesh:'tail-fur'} as T];
    if(p.name==='head'&&p.mesh==='portrait-face')return [p,{...p,name:'head-fur',mesh:'face-fur'} as T];
    return [p];
  });
}
