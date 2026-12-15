import type {Vec3} from './pasho-model';
export type VachiCoatMode=0|1|2|3|4|5;
export const VACHI_CREAM:Vec3=[1,.89,.76];
const EAR_TIP:Vec3=[.40,.17,.095],IRIS_RIM:Vec3=[.22,.095,.035],EAR_INNER:Vec3=[.79,.38,.28],LOCK_ROOT:Vec3=[.69,.23,.045],LOCK_TIP:Vec3=[1,.60,.21];
const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a:Vec3,b:Vec3,t:number):Vec3=>t===0?a:t===1?b:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
export function vachiCoatMode(name:string,portrait:boolean):VachiCoatMode{
  if(!portrait)return 0;
  if(name==='head'||name==='head-fur')return 4;
  if(/^forelock[0-4]$/.test(name))return 5;
  if(name==='tail'||name==='tail-fur')return 1;
  if(/^ear-?1$/.test(name))return 2;
  if(/^eye-iris-?1$/.test(name))return 3;
  return 0;
}
export function vachiTailCreamWeight(local:Vec3):number{
  const [x,y,z]=local,edge=-.43+.038*Math.sin(9*y+4*z)+.025*Math.sin(15*z-3*y);
  return 1-smooth(edge-.16,edge+.16,x);
}
/** Cream cheeks and muzzle merge into the orange face with a softly irregular edge. */
export function vachiFaceCreamWeight([x,y,z]:Vec3):number{
  const boundary=-.22+.16*Math.abs(x)+.018*Math.sin(10*x+4*z);
  return (1-smooth(boundary-.115,boundary+.115,y))*smooth(-.06,.40,z);
}
/** Pigment follows recessed ear surface, with a cream border and pink center. */
export function vachiEarWeights([x,y,z]:Vec3):{inner:number;pink:number}{
  const width=Math.max(.15,.79-.45*y),r=Math.hypot((x-.055*((y+1)*.5)**2)/(width*.68),(y-.04)/.81);
  const front=smooth(.04,.23,z),inner=front*(1-smooth(.83,1.02,r));
  return {inner,pink:inner*(1-smooth(.43,.79,r))};
}
export function vachiCoatColor(base:Vec3,local:Vec3,mode:VachiCoatMode):Vec3{
  if(mode===1)return mix(base,VACHI_CREAM,vachiTailCreamWeight(local));
  if(mode===2){
    const edge=mix(base,EAR_TIP,.72*smooth(.42,.93,local[1])),w=vachiEarWeights(local);
    return mix(mix(edge,VACHI_CREAM,w.inner),EAR_INNER,w.pink*.86);
  }
  if(mode===5){
    const [x,y,z]=local,light=.36*smooth(-.2,.9,y)*smooth(-.15,.42,z)*(.5+.5*Math.cos(9*x+2*y));
    return mix(mix(base,LOCK_ROOT,.30*(1-smooth(-.85,.35,y))),LOCK_TIP,light);
  }
  if(mode===4)return mix(base,VACHI_CREAM,vachiFaceCreamWeight(local));
  if(mode===3){
    const [x,y]=local,r=Math.hypot(x,y),angle=Math.atan2(y,x);
    const streak=.17*smooth(.12,.45,r)*(1-smooth(.65,.99,r))*(.5+.5*Math.cos(19*angle+5*r));
    return mix(mix(base,[.82,.48,.16],streak),IRIS_RIM,.80*smooth(.65,.97,r));
  }
  return base;
}
/** Local-space markings, evaluated per fragment on GPU and per vertex on CPU. */
export const vachiCoatGLSL=`
vec3 coatColor(vec3 base,vec3 p,float mode){
 if(mode<.5)return base;
 if(mode<1.5){
   float edge=-.43+.038*sin(9.0*p.y+4.0*p.z)+.025*sin(15.0*p.z-3.0*p.y);
   return mix(base,vec3(1.,.89,.76),1.0-smoothstep(edge-.16,edge+.16,p.x));
 }
 if(mode<2.5){
   float width=max(.15,.79-.45*p.y),t=(p.y+1.)*.5;
   float r=length(vec2((p.x-.055*t*t)/(width*.68),(p.y-.04)/.81));
   float inner=smoothstep(.04,.23,p.z)*(1.-smoothstep(.83,1.02,r));
   float pink=inner*(1.-smoothstep(.43,.79,r));
   vec3 edge=mix(base,vec3(.40,.17,.095),.72*smoothstep(.42,.93,p.y));
   return mix(mix(edge,vec3(1.,.89,.76),inner),vec3(.79,.38,.28),pink*.86);
 }
 if(mode<3.5){
   float r=length(p.xy),angle=atan(p.y,p.x+.000001);
   float streak=.17*smoothstep(.12,.45,r)*(1.-smoothstep(.65,.99,r))*(.5+.5*cos(19.*angle+5.*r));
   return mix(mix(base,vec3(.82,.48,.16),streak),vec3(.22,.095,.035),.80*smoothstep(.65,.97,r));
 }
 if(mode>4.5){
   float light=.36*smoothstep(-.2,.9,p.y)*smoothstep(-.15,.42,p.z)*(.5+.5*cos(9.*p.x+2.*p.y));
   return mix(mix(base,vec3(.69,.23,.045),.30*(1.-smoothstep(-.85,.35,p.y))),vec3(1.,.60,.21),light);
 }
 float boundary=-.22+.16*abs(p.x)+.018*sin(10.0*p.x+4.0*p.z);
 return mix(base,vec3(1.,.89,.76),(1.0-smoothstep(boundary-.115,boundary+.115,p.y))*smoothstep(-.06,.40,p.z));
}
`;
