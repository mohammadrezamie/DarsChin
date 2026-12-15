import type {SurfaceKind,XYZ} from './vachi-spatial';
export const VACHI_TILE_SIZE=128;
export const vachiTextureKinds=['smooth','fur','weave','rubber'] as const;
export type VachiTextureKind=typeof vachiTextureKinds[number];
export type VachiMaterial={texture:VachiTextureKind;repeat:number;strength:number;sheen:number;specular:number;relief:number};
export const vachiMaterials:Readonly<Record<SurfaceKind,VachiMaterial>>={
  fur:{texture:'fur',repeat:1.75,strength:.17,sheen:.14,specular:.40,relief:0.48},
  cloth:{texture:'weave',repeat:2.6,strength:.13,sheen:.035,specular:.45,relief:0.3},
  rubber:{texture:'rubber',repeat:2.1,strength:.085,sheen:.015,specular:.62,relief:0.16},
  plastic:{texture:'smooth',repeat:1,strength:0,sheen:0,specular:1,relief:0},
  paper:{texture:'smooth',repeat:1,strength:0,sheen:.015,specular:.35,relief:0},
  eye:{texture:'smooth',repeat:1,strength:0,sheen:0,specular:1.15,relief:0},
};
const tau=2*Math.PI;
const fract=(x:number)=>x-Math.floor(x);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const hash=(x:number,y:number)=>fract(Math.sin(x*127.1+y*311.7+17.3)*43758.5453);
const wrap=(x:number,n:number)=>((x%n)+n)%n;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function noise(u:number,v:number,n:number,m:number){
  const x=fract(u)*n,y=fract(v)*m,i=Math.floor(x),j=Math.floor(y);
  const sx=x-i,sy=y-j,fx=sx*sx*(3-2*sx),fy=sy*sy*(3-2*sy);
  const sample=(a:number,b:number)=>hash(wrap(a,n),wrap(b,m));
  return mix(mix(sample(i,j),sample(i+1,j),fx),mix(sample(i,j+1),sample(i+1,j+1),fx),fy);
}
/** Original periodic material field. R encodes centered tone and G encodes
 * centered roughness variation. No network, image files, randomness or UV seams. */
export function sampleVachiTexture(kind:VachiTextureKind,u:number,v:number):readonly[number,number]{
  u=Number.isFinite(u)?fract(u):0;v=Number.isFinite(v)?fract(v):0;
  if(kind==='smooth')return [.5,.5];
  if(kind==='fur'){
    // Three periodic scales distinguish broad fur clumps from finer strands.
    // Warping follows the grain; no independent random texels or hard seams.
    const warp=.023*Math.sin(tau*(3*v+2*u))+.012*Math.sin(tau*5*v);
    const grain=u+warp,clumps=noise(grain,v,13,4);
    const strands=noise(grain+.024*(clumps-.5),v,43,6);
    const undercoat=noise(u,v,9,13);
    const ridge=.5+.5*Math.sin(tau*(37*grain+2*v+.33*clumps));
    const highlight=Math.pow(ridge,3);
    return [clamp(.16+.27*strands+.24*clumps+.20*undercoat+.13*highlight),
      clamp(.22+.39*strands+.20*clumps+.14*undercoat)];
  }
  if(kind==='weave'){
    const x=.5+.5*Math.sin(tau*16*u),y=.5+.5*Math.sin(tau*16*v);
    const cross=.5+.5*Math.cos(tau*8*(u+v));
    const thread=mix(x,y,cross),grain=noise(u,v,32,32);
    return [clamp(.20+.48*thread+.23*grain),clamp(.30+.45*thread+.15*grain)];
  }
  const grain=noise(u,v,27,27),pore=noise(u,v,14,14);
  return [clamp(.24+.54*grain+.12*pore),clamp(.35+.50*pore)];
}
export function buildVachiTexture(kind:VachiTextureKind):Uint8Array{
  const size=VACHI_TILE_SIZE,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [tone,rough]=sampleVachiTexture(kind,(x+.5)/size,(y+.5)/size),i=(y*size+x)*4;
    data[i]=Math.round(tone*255);data[i+1]=Math.round(rough*255);data[i+2]=128;data[i+3]=255;
  }
  // Pack a signed, wrapped U slope into the existing blue channel. Alpha
  // stays opaque; no new textures or shader fetches are required.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const left=data[(y*size+wrap(x-1,size))*4],right=data[(y*size+wrap(x+1,size))*4];
    const slope=Math.max(-1,Math.min(1,3*(right-left)/255));
    data[(y*size+x)*4+2]=128+Math.round(127*slope);
  }
  return data;
}
/** Broad material coloration, shared by GPU and software. Microtexture is GPU
 * only because low-resolution software triangles cannot sample it reliably. */
export function vachiBroadTone(material:SurfaceKind,local:XYZ):number{
  const y=Math.max(-1,Math.min(1,local[1]));
  return material==='fur'?1+.035*y:material==='cloth'?1+.025*y:1;
}
