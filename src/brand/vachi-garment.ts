import type {Part,Vec3} from './pasho-model';
import type {VachiIndexedMesh} from './vachi-indexed-mesh';

export type GarmentQuality='full'|'low';
export type GarmentKind='sleeve'|'trouser';
export type VachiRenderPart=Part & {geometry?:VachiIndexedMesh};
type Chain=readonly [Vec3,Vec3,Vec3];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec3,t:number):Vec3=>[a[0]*t,a[1]*t,a[2]*t];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec3,fallback:Vec3=[1,0,0]):Vec3=>{const d=Math.hypot(...a);return d>1e-8?mul(a,1/d):fallback;};
const lerp=(a:Vec3,b:Vec3,t:number):Vec3=>add(mul(a,1-t),mul(b,t));
const counts={full:{rings:17,sides:20},low:{rings:11,sides:12}} as const;
function topology(quality:GarmentQuality){
  const {rings,sides}=counts[quality],indices:number[]=[];
  for(let i=0;i<rings-1;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=b+sides,d=a+sides;
    indices.push(a,b,c,a,c,d);
  }
  const first=rings*sides,last=first+1;
  for(let j=0;j<sides;j++){
    const next=(j+1)%sides,base=(rings-1)*sides;
    indices.push(first,next,j,last,base+j,base+next);
  }
  return new Uint16Array(indices);
}
const indexBuffers={full:topology('full'),low:topology('low')};
export function vachiGarmentIndices(quality:GarmentQuality){return indexBuffers[quality];}

/** A continuous rounded-corner sweep from three solved joint centers. The
 * corner is deliberately rounded rather than leaving a ball at the elbow.
 * No global state, physics simulation, external model, or skin weights. */
function frame(chain:Chain,t:number){
  const [a,b,c]=chain,u=unit(sub(b,a)),v=unit(sub(c,b),u);
  const reach=Math.min(Math.hypot(...sub(b,a)),Math.hypot(...sub(c,b)))*.44;
  const before=sub(b,mul(u,reach)),after=add(b,mul(v,reach));
  if(t<=.30)return {center:lerp(a,before,t/.30),tangent:u};
  if(t>=.70)return {center:lerp(after,c,(t-.70)/.30),tangent:v};
  const s=(t-.30)/.40;
  return {center:lerp(lerp(before,b,s),lerp(b,after,s),s),tangent:unit(lerp(u,v,s),u)};
}
export function vachiGarmentRadius(kind:GarmentKind,t:number,theta:number){
  const g=(v:number)=>Math.exp(-v*v);
  const base=kind==='sleeve'?.166-.047*t:.177-.056*t;
  const taper=1-.17*g((t-.97)/.09);
  // Long drape folds stay shallow; compression is concentrated around the
  // elbow/knee and ribbed cuff, not an evenly corrugated tube.
  const body=.024*Math.cos(3*theta+.9*Math.sin(2*Math.PI*t));
  const joint=(kind==='sleeve'?.048:.061)*g((t-.52)/.19)*Math.sin(11*Math.PI*t+1.6*Math.cos(theta));
  const cuff=.031*g((t-.85)/.12)*Math.sin(18*Math.PI*t+2*theta);
  return base*taper*(1+body+joint+cuff);
}
export function buildVachiGarment(chain:Chain,kind:GarmentKind,quality:GarmentQuality):VachiIndexedMesh{
  const {rings,sides}=counts[quality],origin=chain[0];
  const a=unit(sub(chain[1],origin)),b=unit(sub(chain[2],chain[1]),a);
  const fallback=unit(cross(a,Math.abs(a[1])<.9?[0,1,0]:[1,0,0]));
  const plane=unit(cross(a,b),fallback);
  const vertices=new Float32Array((rings*sides+2)*6);
  const points:Vec3[]=[],radials:Vec3[]=[];
  for(let i=0;i<rings;i++){
    const t=i/(rings-1),f=frame(chain,t),side=unit(cross(f.tangent,plane),fallback);
    for(let j=0;j<sides;j++){
      const angle=2*Math.PI*j/sides,radial=add(mul(plane,Math.cos(angle)),mul(side,Math.sin(angle)));
      points.push(add(sub(f.center,origin),mul(radial,vachiGarmentRadius(kind,t,angle))));
      radials.push(radial);
    }
  }
  for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
    const idx=i*sides+j,around=sub(points[i*sides+(j+1)%sides],points[i*sides+(j+sides-1)%sides]);
    const along=sub(points[Math.min(rings-1,i+1)*sides+j],points[Math.max(0,i-1)*sides+j]);
    let n=unit(cross(around,along),radials[idx]);
    if(dot(n,radials[idx])<0)n=mul(n,-1);
    vertices.set(points[idx],idx*6);vertices.set(n,idx*6+3);
  }
  vertices.set([0,0,0,...mul(a,-1)],rings*sides*6);
  vertices.set([...sub(chain[2],origin),...b],(rings*sides+1)*6);
  return {vertices,indices:vachiGarmentIndices(quality)};
}

/** Rendering-only conversion: keep the canonical solved joint parts for
 * animation/attachment contracts, remove their overlapping visual shells.
 * If a chain is missing, retain the original three parts for that limb. */
export function withVachiGarments(parts:Part[],portrait:boolean,quality:GarmentQuality):VachiRenderPart[]{
  if(!portrait)return parts;
  const byName=new Map(parts.map(p=>[p.name,p])),body=byName.get('hoodie');
  if(!body)return parts;
  const replacement=new Map<string,VachiRenderPart>(),removed=new Set<string>();
  for(const s of [-1,1])for(const kind of ['sleeve','trouser'] as const){
    const names=kind==='sleeve'?['sleeve','elbow','forearm']:['leg','knee','shin'];
    const upper=byName.get(names[0]+s),joint=byName.get(names[1]+s),lower=byName.get(names[2]+s);
    const end=byName.get((kind==='sleeve'?'wrist':'ankle-cuff')+s);
    if(!upper||!joint||!lower||!end)continue;
    const root:Vec3=kind==='sleeve'?[s*.39,body.center[1]+.20,.085]:[s*.23,body.center[1]-.35,0];
    const chain:Chain=[root,joint.center,end.center];
    replacement.set(upper.name,{...upper,center:root,scale:[1,1,1],pitch:0,roll:0,geometry:buildVachiGarment(chain,kind,quality)});
    removed.add(joint.name);removed.add(lower.name);
  }
  return parts.filter(p=>!removed.has(p.name)).map(p=>replacement.get(p.name)??p);
}
