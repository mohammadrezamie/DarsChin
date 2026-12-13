import {vachiGroomVertex} from './vachi-groom';
import {vachiFaceVertex} from './vachi-face';
/** Original, reusable rounded geometry for the VACHI character. No imported assets. */
export const customMeshKinds=['ear','tuft','tail','box','arch','disc','fox-head','cheek','muzzle','swept-tuft','expression-arc','plush-tail','smile-arc','sneaker','almond-eye','fabric-limb','fox-paw','hoodie-body','portrait-face','groom-ear','groom-lock','groom-cheek'] as const;
export type CustomMeshKind=typeof customMeshKinds[number];
type V=[number,number,number];
type Vertex={p:V;n:V};
const unit=(v:V):V=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d]};
const signedPow=(x:number,e:number)=>Math.sign(x)*Math.pow(Math.abs(x),e);
function sculpt(kind:Exclude<CustomMeshKind,'arch'|'disc'>,theta:number,phi:number):Vertex{
  const x=Math.sin(theta)*Math.cos(phi),y=Math.cos(theta),z=Math.sin(theta)*Math.sin(phi);
  if(kind==='portrait-face')return vachiFaceVertex(x,y,z);
  if(kind==='groom-ear'||kind==='groom-lock'||kind==='groom-cheek')return vachiGroomVertex(kind,x,y,z);
  if(kind==='box'){
    const p:V=[signedPow(x,.46),signedPow(y,.46),signedPow(z,.46)];
    return {p,n:unit(p.map(c=>signedPow(c,2/.46-1)) as V)};
  }
  // Rounded sneaker upper: a soft superellipsoid with the toe lower than
  // the heel. The inverse-transpose normal preserves the sculpted profile.
  if(kind==='sneaker'){
    const e=.65,q:V=[signedPow(x,e),signedPow(y,e),signedPow(z,e)];
    const n=q.map(c=>signedPow(c,2/e-1)) as V;
    const fy=.88-.18*q[2],fx=.94-.08*q[2],drop=-.12*q[2];
    return {p:[q[0]*fx,q[1]*fy+drop,q[2]],n:unit([n[0]/fx,n[1]/fy,n[2]+.08*q[0]*n[0]/fx+(.18*q[1]+.12)*n[1]/fy])};
  }
  // Eye silhouette pinches gently at the outer corners. The pupil remains
  // a separate optical surface; this is a closed mesh, not a flat decal.
  if(kind==='almond-eye'){
    const fy=1-.32*x*x;
    return {p:[x,y*fy,z],n:unit([x+.64*x*y*y/fy,y/fy,z])};
  }
  // Broad fabric cross section with a subtle two-lobe drape along the limb.
  // Endpoints and rig joints remain identical to the existing sphere.
  if(kind==='fabric-limb'){
    const f=1.04+.10*y+.055*Math.cos(2*Math.PI*y);
    const df=.10-.11*Math.PI*Math.sin(2*Math.PI*y);
    return {p:[x*f,y,z*f],n:unit([x/f,y-(x*x+z*z)*df/f,z/f])};
  }
  // A compact mitten-like fox paw, slightly wider near the fingers.
  if(kind==='fox-paw'){
    const e=.76,q:V=[signedPow(x,e),signedPow(y,e),signedPow(z,e)],n=q.map(k=>signedPow(k,2/e-1)) as V;
    const f=.86+.13*q[1];
    return {p:[q[0]*f,q[1],q[2]*.83],n:unit([n[0]/f,n[1]-.13*q[0]*n[0]/f,n[2]/.83])};
  }
  // Structured sweatshirt: round shoulders, straighter sides and tapered hem.
  if(kind==='hoodie-body'){
    const e=.79,q:V=[signedPow(x,e),signedPow(y,e),signedPow(z,e)],n=q.map(k=>signedPow(k,2/e-1)) as V;
    const f=.91+.08*q[1],d=.93+.04*q[1];
    return {p:[q[0]*f,q[1],q[2]*d],n:unit([n[0]/f,n[1]-.08*q[0]*n[0]/f-.04*q[2]*n[2]/d,n[2]/d])};
  }
  // Face-specific closed surfaces: broad forehead, tapered lower head and
  // flattened cheek/muzzle profiles. Normals follow the inverse transpose.
  if(kind==='fox-head'||kind==='cheek'||kind==='muzzle'){
    const fx=kind==='fox-head'?.93+.12*y:kind==='cheek'?.90+.08*y:.91+.14*y;
    const fz=kind==='fox-head'?.97+.035*y:kind==='cheek'?.90-.06*y:.92-.04*y;
    const dx=kind==='fox-head'?.12:kind==='cheek'?.08:.14;
    const dz=kind==='fox-head'?.035:kind==='cheek'?-.06:-.04;
    return {p:[x*fx,y,z*fz],n:unit([x/fx,y-x*x*dx/fx-z*z*dz/fz,z/fz])};
  }
  // Rounded expressive arc: a closed surface bent upward at its center.
  // The derivative of the shear is used for the inverse-transpose normal.
  if(kind==='expression-arc'){
    const bend=.34*(1-x*x);
    return {p:[x,y+bend,z],n:unit([x+.68*x*y,y,z])};
  }
  // Smile with raised corners and a depth curve around the muzzle.
  if(kind==='smile-arc'){
    return {p:[x,y-.50*(1-x*x),z-.90*x*x],n:unit([x-x*y+1.8*x*z,y,z])};
  }
  // Fuller tail with a continuous swept centerline and an anchored root.
  // x runs from tip (-1) to root (+1). Keep the end positions unchanged so
  // the existing cream tip remains attached to the same moving assembly.
  if(kind==='plush-tail'){
    const fy=.94+.15*x+.12*(1-x*x),fz=.94+.12*x+.09*(1-x*x);
    const bend=.22*(1-x*x),dy=.15-.24*x,dz=.12-.18*x,db=-.44*x;
    return {p:[x,y*fy+bend,z*fz],n:unit([x-y*(y*dy+db)/fy-z*z*dz/fz,y/fy,z/fz])};
  }
  // Swept sculpted tuft: bend the longitudinal axis and transform the normal
  // with the inverse-transpose Jacobian. The mesh remains closed.
  if(kind==='swept-tuft'){
    const fx=.83-.38*y,fz=.86-.20*y,bend=.24*(y+1)*(y+1)/4;
    return {p:[x*fx+bend,y,z*fz],n:unit([x/fx,y-x*(-.38*x+.12*(y+1))/fx+.20*z*z/fz,z/fz])};
  }
  // Taper a closed surface along its long axis, transforming normals by the
  // inverse transpose of the local deformation. No pointed cone seams.
  const tail=kind==='tail',axis=tail?-x:y;
  const fx=kind==='ear'?.80-.48*axis:kind==='tuft'?.83-.38*axis:.88-.26*axis;
  const fz=kind==='ear'?.80-.23*axis:kind==='tuft'?.86-.20*axis:.90-.23*axis;
  const dx=kind==='ear'?-.48:kind==='tuft'?-.38:-.26;
  const dz=kind==='ear'?-.23:kind==='tuft'?-.20:-.23;
  if(tail)return {p:[x,y*fx,z*fz],n:unit([x+y*y*dx/fx+z*z*dz/fz,y/fx,z/fz])};
  return {p:[x*fx,y,z*fz],n:unit([x/fx,y-x*x*dx/fx-z*z*dz/fz,z/fz])};
}
function arch(theta:number,phi:number):Vertex{
  const a=Math.cos(theta),b=Math.sin(theta),c=Math.cos(phi),d=Math.sin(phi);
  return {p:[a*(1+.12*c),b*(1+.12*c),.12*d],n:[a*c,b*c,d]};
}
/** Closed bevelled cylinder, with flat caps and explicit unit normals. */
function buildDisc(quality:'full'|'low'):Float32Array{
  const count=quality==='full'?48:16,out:number[]=[];
  const h=Math.SQRT1_2;
  const profile=[
    [0,1,0,1],[.84,1,0,1],[.95,.72,h,h],[1,.32,1,0],
    [1,-.32,1,0],[.95,-.72,h,-h],[.84,-1,0,-1],[0,-1,0,-1],
  ];
  const point=(i:number,j:number):Vertex=>{
    const [r,y,nr,ny]=profile[i],a=2*Math.PI*j/count,c=Math.cos(a),s=Math.sin(a);
    return {p:[r*c,y,r*s],n:[nr*c,ny,nr*s]};
  };
  const emit=(a:Vertex,b:Vertex,c:Vertex)=>out.push(...a.p,...a.n,...b.p,...b.n,...c.p,...c.n);
  for(let i=0;i<profile.length-1;i++)for(let j=0;j<count;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    if(i!==profile.length-2)emit(a,b,c);
    if(i!==0)emit(a,c,d);
  }
  return new Float32Array(out);
}
export function buildCustomMesh(kind:CustomMeshKind,quality:'full'|'low'='full'):Float32Array{
  if(kind==='disc')return buildDisc(quality);
  const rings=quality==='full'?24:9,segments=quality==='full'?32:12;
  const out:number[]=[];
  const point=(i:number,j:number)=>kind==='arch'?arch(Math.PI*i/rings,Math.PI*2*j/segments):sculpt(kind,Math.PI*i/rings,Math.PI*2*j/segments);
  const emit=(a:Vertex,b:Vertex,c:Vertex)=>{out.push(...a.p,...a.n,...b.p,...b.n,...c.p,...c.n)};
  for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    // Closed sculpted shapes skip degenerate triangles at their poles.
    if(kind==='arch'||i!==rings-1)emit(a,b,c);
    if(kind==='arch'||i!==0)emit(a,c,d);
  }
  return new Float32Array(out);
}
