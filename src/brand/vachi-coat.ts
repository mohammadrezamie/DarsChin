import type {Vec3} from './pasho-model';
export type VachiCoatMode=0|1|2|3|4;
export const VACHI_CREAM:Vec3=[1,.89,.76];
const EAR_TIP:Vec3=[.40,.17,.095],IRIS_RIM:Vec3=[.22,.095,.035];
const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a:Vec3,b:Vec3,t:number):Vec3=>t===0?a:t===1?b:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
export function vachiCoatMode(name:string,portrait:boolean):VachiCoatMode{
  if(!portrait)return 0;
  if(name==='head')return 4;
  if(name==='tail')return 1;
  if(/^ear-?1$/.test(name))return 2;
  if(/^eye-iris-?1$/.test(name))return 3;
  return 0;
}
export function vachiTailCreamWeight(local:Vec3):number{
  const [x,y,z]=local,edge=-.43+.06*Math.sin(13*y+5*z)+.045*Math.sin(23*z-4*y);
  return 1-smooth(edge-.13,edge+.13,x);
}
/** Cream cheeks and muzzle merge into the orange face with a softly irregular edge. */
export function vachiFaceCreamWeight([x,y,z]:Vec3):number{
  const boundary=-.20+.10*Math.abs(x)+.035*Math.sin(16*x+5*z);
  return (1-smooth(boundary-.10,boundary+.10,y))*smooth(-.06,.40,z);
}
export function vachiCoatColor(base:Vec3,local:Vec3,mode:VachiCoatMode):Vec3{
  if(mode===1)return mix(base,VACHI_CREAM,vachiTailCreamWeight(local));
  if(mode===2)return mix(base,EAR_TIP,.72*smooth(.42,.93,local[1]));
  if(mode===4)return mix(base,VACHI_CREAM,vachiFaceCreamWeight(local));
  if(mode===3)return mix(base,IRIS_RIM,.80*smooth(.65,.97,Math.hypot(local[0],local[1])));
  return base;
}
/** Local-space markings, evaluated per fragment on GPU and per vertex on CPU. */
export const vachiCoatGLSL=`
vec3 coatColor(vec3 base,vec3 p,float mode){
 if(mode<.5)return base;
 if(mode<1.5){
   float edge=-.43+.06*sin(13.0*p.y+5.0*p.z)+.045*sin(23.0*p.z-4.0*p.y);
   return mix(base,vec3(1.,.89,.76),1.0-smoothstep(edge-.13,edge+.13,p.x));
 }
 if(mode<2.5)return mix(base,vec3(.40,.17,.095),.72*smoothstep(.42,.93,p.y));
 if(mode<3.5)return mix(base,vec3(.22,.095,.035),.80*smoothstep(.65,.97,length(p.xy)));
 float boundary=-.20+.10*abs(p.x)+.035*sin(16.0*p.x+5.0*p.z);
 return mix(base,vec3(1.,.89,.76),(1.0-smoothstep(boundary-.10,boundary+.10,p.y))*smoothstep(-.06,.40,p.z));
}
`;
