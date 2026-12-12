import type {Vec3} from './pasho-model';
/** Bounded, aspect-preserving render targets. Pixel density is never applied twice. */
export function vachiRenderSize(width:number,height:number,dpr:number,cap:number){
  const valid=(n:number)=>Number.isFinite(n)&&n>0?n:1;
  const w=valid(width),h=valid(height),limit=Math.max(1,Math.floor(valid(cap)));
  const scale=Math.min(2,valid(dpr),limit/Math.max(w,h));
  return {width:Math.max(1,Math.min(limit,Math.round(w*scale))),height:Math.max(1,Math.min(limit,Math.round(h*scale)))};
}
const unit=(x:number,y:number,z:number):Vec3=>{const n=Math.hypot(x,y,z)||1;return [x/n,y/n,z/n];};
const key=unit(-.55,.8,1),fill=unit(.75,.35,.6),half=unit(key[0],key[1],key[2]+1);
const dot=(a:Vec3,b:Vec3)=>Math.max(0,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);
/** Artist-directed lighting, not a physical material or color-management pipeline. */
export function vachiVertexColor(normal:Vec3,base:Vec3,roughness:number):Vec3{
  const n=unit(...normal),d=dot(n,key),f=dot(n,fill);
  const rim=Math.pow(1-Math.max(0,n[2]),2.4)*.11;
  const spec=Math.pow(dot(n,half),85-73*roughness)*(1-roughness)*.32;
  const sky=.08*(n[1]*.5+.5),ambient=.39+sky;
  return base.map((value,i)=>255*Math.max(0,Math.min(1,value*(ambient+d*.43*[1,.96,.90][i]+f*.13*[.78,.91,1][i])+rim*[.65,.88,1][i]+spec))) as Vec3;
}
