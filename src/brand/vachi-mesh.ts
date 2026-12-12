/** Original, reusable rounded geometry for the VACHI character. No imported assets. */
export const customMeshKinds=['ear','tuft','tail','box','arch'] as const;
export type CustomMeshKind=typeof customMeshKinds[number];
type V=[number,number,number];
type Vertex={p:V;n:V};
const unit=(v:V):V=>{const d=Math.hypot(...v)||1;return [v[0]/d,v[1]/d,v[2]/d]};
const signedPow=(x:number,e:number)=>Math.sign(x)*Math.pow(Math.abs(x),e);
function sculpt(kind:Exclude<CustomMeshKind,'arch'>,theta:number,phi:number):Vertex{
  const x=Math.sin(theta)*Math.cos(phi),y=Math.cos(theta),z=Math.sin(theta)*Math.sin(phi);
  if(kind==='box'){
    const p:V=[signedPow(x,.46),signedPow(y,.46),signedPow(z,.46)];
    return {p,n:unit(p.map(c=>signedPow(c,2/.46-1)) as V)};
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
export function buildCustomMesh(kind:CustomMeshKind,quality:'full'|'low'='full'):Float32Array{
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
