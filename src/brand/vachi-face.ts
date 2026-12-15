import type {Part,Vec3} from './pasho-model';
import {isRedundantVachiGroomLayer,vachiGroomMesh} from './vachi-groom';
import {buildVachiFacialArc} from './vachi-facial-arc';
import {buildVachiOpticalPatch} from './vachi-optical-surface';
import {buildVachiMuzzlePatch} from './vachi-muzzle-surface';
import type {VachiRenderPart} from './vachi-garment';
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit=(v:Vec3):Vec3=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d];};
const gaussian=(x:number,y:number)=>Math.exp(-x*x-y*y);
/** Continuous closed head surface. Broad cheek volumes and a forward muzzle
 * grow out of the same orange/cream surface, rather than stacked ellipsoids.
 * The deformation is deterministic, and the back retains the fox-head shape. */
export function vachiFacePoint(x:number,y:number,z:number):Vec3{
  const front=Math.max(0,z),gate=front*front;
  const cheek=gaussian((Math.abs(x)-.60)/.39,(y+.35)/.34);
  const muzzle=gaussian(x/.48,(y+.32)/.32);
  const lower=gaussian(x/.85,(y+.36)/.39);
  return [x*(.93+.12*y+.21*gate*lower),y,
    z*(.97+.035*y)+gate*(.55*muzzle+.21*cheek)];
}
/** Invert the projected horizontal coordinate on the closed front surface.
 * At fixed y, z²=1-y²-sourceX². The existing face deformation reduces to
 * a strictly increasing scalar function. Safeguarded Newton normally
 * converges in 3–4 iterations; retain bisection for any residual. */
export function vachiFaceFrontDepth(x:number,y:number):number{
  if(!Number.isFinite(x)||!Number.isFinite(y))return 0;
  const r2=Math.max(0,1-y*y),r=Math.sqrt(r2),A=.93+.12*y;
  if(r===0||Math.abs(x)>=r*A)return 0;
  const B=.21*Math.exp(-Math.pow((y+.36)/.39,2)),k=.85*.85;
  let lower=-r,upper=r,sourceX=Math.max(-r,Math.min(r,x/A));
  let converged=false;
  for(let i=0;i<6;i++){
    const q=sourceX*sourceX,z2=Math.max(0,r2-q),g=B*Math.exp(-q/k);
    const residual=sourceX*(A+g*z2)-x;
    if(Math.abs(residual)<1e-12){converged=true;break;}
    if(residual<0)lower=sourceX;else upper=sourceX;
    const derivative=A+g*(r2-3*q-2*q*z2/k),next=sourceX-residual/derivative;
    sourceX=Number.isFinite(next)&&next>lower&&next<upper?next:(lower+upper)/2;
  }
  if(!converged){
    for(let i=0;i<36;i++){
      const q=sourceX*sourceX,projected=sourceX*(A+B*Math.exp(-q/k)*Math.max(0,r2-q));
      if(Math.abs(projected-x)<1e-12)break;
      if(projected<x)lower=sourceX;else upper=sourceX;
      sourceX=(lower+upper)/2;
    }
  }
  return vachiFacePoint(sourceX,y,Math.sqrt(Math.max(0,r2-sourceX*sourceX)))[2];
}
/** Cofactor transform of the original radial normal. Finite differences
 * evaluate the smooth deformation at mesh-build time, not per animation frame. */
export function vachiFaceVertex(x:number,y:number,z:number):{p:Vec3;n:Vec3}{
  const h=1e-4;
  const dx=sub(vachiFacePoint(x+h,y,z),vachiFacePoint(x-h,y,z));
  const dy=sub(vachiFacePoint(x,y+h,z),vachiFacePoint(x,y-h,z));
  const dz=sub(vachiFacePoint(x,y,z+h),vachiFacePoint(x,y,z-h));
  const a=cross(dy,dz),b=cross(dz,dx),c=cross(dx,dy);
  return {p:vachiFacePoint(x,y,z),n:unit([a[0]*x+b[0]*y+c[0]*z,a[1]*x+b[1]*y+c[1]*z,a[2]*x+b[2]*y+c[2]*z])};
}
/** Keep canonical attachment names/pose for compatibility, but draw one head
 * surface. Tufts, eyes, nose, lips and ear articulation remain independent. */
export function withVachiFace<T extends Part>(parts:T[],portrait:boolean):(T & VachiRenderPart)[]{
  const head=parts.find(p=>p.name==='head');
  if(!portrait||!head)return parts;
  const byName=new Map(parts.map(p=>[p.name,p]));
  return parts.filter(p=>!['cheek1','cheek-1','muzzle'].includes(p.name)&&!isRedundantVachiGroomLayer(p.name))
    .map(p=>{
      if(/^(brow|eye-lid)-?1$/.test(p.name)){
        const eye=p.name.startsWith('eye-lid')?byName.get(p.name.replace('eye-lid','eye-white')):undefined;
        return {...p,center:head.center,scale:[1,1,1] as Vec3,roll:head.roll,pitch:head.pitch,geometry:buildVachiFacialArc(head,p,eye,vachiFaceFrontDepth)};
      }
      if(/^eye(?:-white|-iris|-glint|-secondary-glint)?-?1$/.test(p.name)){
        const side=p.name.endsWith('-1')?-1:1,eye=byName.get('eye-white'+side);
        if(eye)return {...p,geometry:buildVachiOpticalPatch(head,p,eye,vachiFaceFrontDepth)};
      }
      if(/^(signature-mouth|signature-teeth|signature-tongue|nose|nose-glint)$/.test(p.name)){
        const base=byName.get(p.name.startsWith('nose')?'nose':'signature-mouth');
        if(base)return {...p,geometry:buildVachiMuzzlePatch(head,p,base,vachiFaceFrontDepth)};
      }
      const mesh=p.name==='head'?'portrait-face':vachiGroomMesh(p.name);
      return mesh?{...p,mesh}:p;
    });
}
