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
export const VACHI_FUR_SAMPLE_LIMIT={full:{'tail-fur':320,'face-fur':640},low:{'tail-fur':112,'face-fur':224}} as const;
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
    out.push({point:vertex.p,normal:vertex.n,flow:unit(projected),length:(tail?.105:.055)*(1+.40*jitter),width:(tail?.038:.021)*(1+.3*jitter),height:(tail?.027:.019)*(1+.3*jitter)});
  }
  return out;
}
/** Four shared vertices per tapered, closed wedge. Smooth normals approximate fur clumps. */
export function buildVachiFur(kind:VachiFurKind,quality:Quality):Float32Array{
  const out:number[]=[];
  for(const a of vachiFurAnchors(kind,quality)){
    const side=unit(cross(a.normal,a.flow)),base=add(a.point,mul(a.normal,-.012)),forward=add(base,mul(a.flow,a.length*.66));
    const vertices:Vertex[]=[
      {p:add(base,mul(side,a.width)),n:unit(add(a.normal,mul(side,.23)))},
      {p:add(base,mul(side,-a.width)),n:unit(add(a.normal,mul(side,-.23)))},
      {p:add(forward,mul(a.flow,a.length*.34)),n:unit(add(a.normal,mul(a.flow,.22)))},
      {p:add(forward,mul(a.normal,a.height+.012)),n:unit(add(a.normal,mul(a.flow,-.16)))},
    ];
    for(const i of [0,1,2,0,3,1,1,3,2,2,3,0]){
      const v=vertices[i];out.push(...v.p,...v.n);
    }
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
