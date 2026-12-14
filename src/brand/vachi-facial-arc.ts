import type {Part,Vec3} from './pasho-model';
import type {VachiIndexedMesh} from './vachi-indexed-mesh';
import {rotateModelPoint} from './vachi-spatial';

const RINGS=13,SIDES=6;
const indices=(()=>{
 const out:number[]=[];
 for(let i=0;i<RINGS-1;i++)for(let j=0;j<SIDES;j++){
  const a=i*SIDES+j,b=i*SIDES+(j+1)%SIDES,c=b+SIDES,d=a+SIDES;
  out.push(a,b,c,a,c,d);
 }
 for(let j=0;j<SIDES;j++){
  const k=(j+1)%SIDES,base=(RINGS-1)*SIDES;
  out.push(RINGS*SIDES,j,k,RINGS*SIDES+1,base+k,base+j);
 }
 return new Uint16Array(out);
})();
export const vachiFacialArcIndices=()=>indices;
type Frame={center:Vec3;roll:number;scale:Vec3};
const unit=(v:Vec3):Vec3=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d];};
function inHead(part:Part,head:Part):Frame{
 return {center:rotateModelPoint(part.center.map((v,i)=>v-head.center[i]) as Vec3,0,-head.roll),roll:part.roll-head.roll,scale:part.scale};
}
/** Visible sclera depth at head-local model coordinates. A point outside the
 * actual pinched aperture does not contribute to the surface envelope. */
export function vachiScleraDepth(eye:Frame,x:number,y:number):number{
 const d=rotateModelPoint([x-eye.center[0],y-eye.center[1],0],0,-eye.roll);
 const u=d[0]/eye.scale[0],v=d[1]/eye.scale[1];
 if(Math.abs(u)>=1)return -Infinity;
 const f=1-.55*u*u,q=1-u*u-(v/f)**2;
 return q>=0?eye.center[2]+eye.scale[2]*Math.sqrt(q):-Infinity;
}
/** A small closed ribbon follows the actual head/sclera envelope. It is
 * head-local and shares the head's solved roll, not a billboard. */
export function buildVachiFacialArc(head:Part,part:Part,eyePart:Part|undefined,frontDepth:(x:number,y:number)=>number):VachiIndexedMesh{
 const arc=inHead(part,head),eye=eyePart?inHead(eyePart,head):undefined,lid=part.name.startsWith('eye-lid')&&!!eye;
 const surface=(x:number,y:number)=>Math.max(head.scale[2]*frontDepth(x/head.scale[0],y/head.scale[1]),lid&&eye?vachiScleraDepth(eye,x,y):-Infinity);
 const vertices=new Float32Array((RINGS*SIDES+2)*6);
 const centers:Vec3[]=[];
 for(let i=0;i<RINGS;i++){
  const u=-1+2*i/(RINGS-1);
  const local:Vec3=lid&&eye
   ?[u*eye.scale[0]*.97,eye.scale[1]*.83*Math.sqrt(Math.max(0,1-(u*.97)**2))*(1-.55*(u*.97)**2),0]
   :[u*arc.scale[0],.014*(1-u*u),0];
  const anchor=lid&&eye?eye:arc;
  const p=rotateModelPoint(local,0,anchor.roll);
  const x=p[0]+anchor.center[0],y=p[1]+anchor.center[1];
  centers.push([x,y,surface(x,y)-.0015]);
 }
 for(let i=0;i<RINGS;i++){
  const p=centers[i],u=-1+2*i/(RINGS-1);
  const before=centers[Math.max(0,i-1)],after=centers[Math.min(RINGS-1,i+1)];
  const tangent=unit([after[0]-before[0],after[1]-before[1],0]),side:Vec3=[-tangent[1],tangent[0],0];
  const taper=.22+.78*Math.sqrt(Math.max(0,1-u*u));
  const width=(lid?.0085:arc.scale[1])*taper,depth=(lid?.008:.009)*taper;
  for(let j=0;j<SIDES;j++){
   const angle=2*Math.PI*j/SIDES,co=Math.cos(angle),si=Math.sin(angle);
   const x=p[0]+side[0]*width*co,y=p[1]+side[1]*width*co;
   const z=surface(x,y)-.0015+depth*si;
   // Normal of the ribbon cross-section, tilted by the local envelope slope.
   const h=.002,dx=(surface(x+h,y)-surface(x-h,y))/(2*h),dy=(surface(x,y+h)-surface(x,y-h))/(2*h);
   const n=unit([side[0]*co-dx*si,side[1]*co-dy*si,si]);
   vertices.set([x,y,z,...n],(i*SIDES+j)*6);
  }
 }
 for(const i of [0,1]){
  const p=centers[i?RINGS-1:0],q=centers[i?RINGS-2:1],n=unit([p[0]-q[0],p[1]-q[1],p[2]-q[2]]);
  vertices.set([...p,...n],(RINGS*SIDES+i)*6);
 }
 return {vertices,indices};
}
