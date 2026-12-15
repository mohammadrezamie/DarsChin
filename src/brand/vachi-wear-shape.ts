import type {Vec3} from './pasho-model';

export type VachiWearKind='fox-paw'|'sneaker'|'hoodie-body'|'sneaker-upper'|'backpack-shell';
const signedPow=(x:number,e:number)=>Math.sign(x)*Math.pow(Math.abs(x),e);
const gaussian=(x:number)=>Math.exp(-x*x);
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit=(v:Vec3):Vec3=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d];};

/** Closed apparel surfaces with local shaping rather than additional floating
 * parts. Local +Y on a paw is distal; +Z on a shoe is the toe. These shapes
 * retain the existing solved parent frame and fit inside its scale budget. */
export function vachiWearPoint(kind:VachiWearKind,x:number,y:number,z:number):Vec3{
 if(kind==='fox-paw'){
  const t=(y+1)*.5;
  // A rounded wrist, a broad palm, and three softly separated knuckle lobes.
  // The shallow bilateral fur grooves are continuous, not disconnected digits.
  const width=.72+.32*gaussian((y-.24)/.78);
  const grooves=gaussian((x-.29)/.14)+gaussian((x+.29)/.14);
  const distal=Math.max(0,y),front=Math.max(0,z);
  return [x*width,y-.11*distal*distal*grooves,z*(.82+.08*t)-.075*front*front*distal*grooves];
 }
 if(kind==='sneaker'){
  // Long rounded toe, lower toe box, narrower heel and fuller ball of foot.
  const width=.87+.13*gaussian((z-.32)/.62),height=.85-.19*z;
  const drop=-.14*z+.08*gaussian((z+.55)/.32);
  return [x*width,y*height+drop,z];
 }
 if(kind==='sneaker-upper'){
  // Raised ankle collar, lower toe; original sole and solved foot unchanged.
  const width=.84+.11*gaussian((z-.2)/.68);
  const height=.82-.30*z,collar=.20*gaussian((z+.45)/.42)-.07*z;
  return [x*width,y*height+collar,z];
 }
 if(kind==='backpack-shell'){
  // Rounded crown, broader loaded lower section and gently curved back.
  const width=.86+.12*gaussian((y+.22)/.80);
  const depth=.88+.10*gaussian((y+.15)/.83);
  const back=Math.max(0,-z);
  return [x*width,y,z*depth-.035*back*back*Math.max(0,1-y*y)];
 }
 // A shaped hem and shoulder rather than one spherical sweatshirt volume.
 const waist=.86+.13*gaussian((y-.28)/.68);
 const depth=.91+.06*y;
 const front=Math.max(0,z),fold=.035*front*front*Math.cos(8*y+3*x)*gaussian((y+.62)/.36);
 return [x*waist,y,z*depth+fold];
}

/** Apply a rounded superellipsoid and transform its normal through the
 * Jacobian of the closed local deformation. Work only at mesh construction. */
export function vachiWearVertex(kind:VachiWearKind,x:number,y:number,z:number):{p:Vec3;n:Vec3}{
 const e=(kind==='sneaker'||kind==='sneaker-upper')?.62:kind==='backpack-shell'?.67:kind==='fox-paw'?.78:.74;
 const q:Vec3=[signedPow(x,e),signedPow(y,e),signedPow(z,e)];
 const normal:Vec3=q.map(v=>signedPow(v,2/e-1)) as Vec3;
 const h=1e-4,f=(a:number,b:number,c:number)=>vachiWearPoint(kind,a,b,c);
 const dx=sub(f(q[0]+h,q[1],q[2]),f(q[0]-h,q[1],q[2]));
 const dy=sub(f(q[0],q[1]+h,q[2]),f(q[0],q[1]-h,q[2]));
 const dz=sub(f(q[0],q[1],q[2]+h),f(q[0],q[1],q[2]-h));
 const a=cross(dy,dz),b=cross(dz,dx),c=cross(dx,dy);
 return {p:f(...q),n:unit([a[0]*normal[0]+b[0]*normal[1]+c[0]*normal[2],a[1]*normal[0]+b[1]*normal[1]+c[1]*normal[2],a[2]*normal[0]+b[2]*normal[1]+c[2]*normal[2]])};
}

/** Shoe footprint is broad across the forefoot and narrower at the heel.
 * The cap remains at exactly y = +/-1, so a planted contact never drifts. */
export function vachiSoleVertex(r:number,y:number,nr:number,ny:number,angle:number):{p:Vec3;n:Vec3}{
 const c=Math.cos(angle),s=Math.sin(angle),x=r*c,z=r*s;
 const f=.94+.09*z-.10*z*z,df=.09-.20*z;
 return {p:[x*f,y,z],n:unit([nr*c/f,ny,nr*s-x*df*nr*c/f])};
}
