import {withVachiFur} from './vachi-fur';
import {withVachiFace} from './vachi-face';
import {withVachiGarments} from './vachi-garment';
import {vachiCoatColor,vachiCoatMode} from './vachi-coat';
import {indexVachiMesh,type VachiIndexedMesh} from './vachi-indexed-mesh';
import {vachiRenderBudget,type VachiQuality} from './vachi-render-budget';
import { buildMesh,pashoPose,pashoHeroPose,pashoProductPose,pashoModelSheetPose,meshKinds,type MeshKind } from './pasho-model';
import { centeredGaze,type Gaze } from './pasho-life';
import type { PashoMood } from './pasho-state';
import {withVachiStage,isFixedVachiStagePart} from './vachi-stage';
import { arrivalTravel } from './pasho-motion';
import { rotateModelPoint,surfaceFor,surfaceRoughness } from './vachi-spatial';
import {vachiRenderSize,vachiVertexColor} from './vachi-lighting';
import {vachiCameraPoint,vachiStageEmission} from './vachi-studio-light';
import {vachiCameraFrame,vachiProjectPoint,type VachiCameraPreset,vachiModelSheetCamera,type VachiModelSheetView} from './vachi-camera';
import {createVachiRaster,type RasterVertex} from './vachi-raster';

/** Bounded true software rendering: depth buffer + interpolated vertex lighting. */
export function createPashoSoftwareRenderer(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const meshes=Object.fromEntries(meshKinds.map(kind=>[kind,indexVachiMesh(buildMesh(kind,'low'))])) as Record<MeshKind,VachiIndexedMesh>;
  // Reuse a single scratch array of projected vertices. Every instance still
  // receives its own pose, normal transform and lighting before rasterizing.
  const projected:RasterVertex[]=[];
  let raster:ReturnType<typeof createVachiRaster>|null=null,frame:ImageData|null=null;
  function draw(mood:PashoMood,time:number,yaw:number,reduced:boolean,gaze:Gaze=centeredGaze,stage=false,preset:VachiCameraPreset='full',quality:VachiQuality='balanced',productPresentation=false,review?:VachiModelSheetView){
    const budget=vachiRenderBudget('software',stage||Boolean(review),quality);
    const {width:w,height:h}=vachiRenderSize(canvas.clientWidth,canvas.clientHeight,budget.dprCap,budget.pixelCap);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;raster=null;frame=null;}
    raster??=createVachiRaster(w,h);frame??=ctx!.createImageData(w,h);
    raster.clear();
    const portrait=Boolean(review)||stage&&(mood==='welcome'||productPresentation);
    const camera=review?vachiModelSheetCamera(review):vachiCameraFrame(stage,preset),aspect=w/h,travel=review?0:arrivalTravel(time,reduced||mood==='idle'||mood==='celebrate'||(portrait));
    for(const p of withVachiFur(withVachiFace(withVachiGarments(withVachiStage(review?pashoModelSheetPose():(productPresentation?pashoProductPose:stage?pashoHeroPose:pashoPose)(mood,time,reduced,gaze),stage&&!review),portrait,'low'),portrait),portrait)){
      const offset=isFixedVachiStagePart(p.name)?0:travel,{vertices:v,indices}=p.geometry??meshes[p.mesh];
      const material=surfaceFor(p.name),roughness=surfaceRoughness[material],emission=vachiStageEmission(p.name,stage);
      const coat=vachiCoatMode(p.name,portrait);
      const transform=(i:number):RasterVertex=>{
        const rotated=rotateModelPoint([v[i]*p.scale[0],v[i+1]*p.scale[1],v[i+2]*p.scale[2]],p.pitch,p.roll);
        const rx=rotated[0]+p.center[0],ry=rotated[1]+p.center[1],rz=rotated[2]+p.center[2];
        const point=vachiCameraPoint([rx,ry,rz],yaw,stage&&!review,preset),z=point[2];
        const [screenX,screenY]=vachiProjectPoint(point,offset,aspect,camera);
        const [nx,ny,nz]=rotateModelPoint([v[i+3]/p.scale[0],v[i+4]/p.scale[1],v[i+5]/p.scale[2]],p.pitch,p.roll);
        const [r,g,b]=vachiVertexColor(vachiCameraPoint([nx,ny,nz],yaw,stage&&!review,preset),vachiCoatColor(p.color,[v[i],v[i+1],v[i+2]],coat),roughness,material,[v[i],v[i+1],v[i+2]],stage,emission);
        const target=projected[i/6]??(projected[i/6]={x:0,y:0,z:0,r:0,g:0,b:0});
        target.x=(screenX+1)*w/2;target.y=(1-screenY)*h/2;target.z=z;
        target.r=r;target.g=g;target.b=b;
        return target;
      };
      // No triangle centroid ordering or scene-layer occlusion overrides.
      // Depth selects the visible surface even for intersecting accessories.
      for(let i=0;i<v.length;i+=6)transform(i);
      for(let i=0;i<indices.length;i+=3)raster.triangle(projected[indices[i]],projected[indices[i+1]],projected[indices[i+2]]);
    }
    frame.data.set(raster.pixels);ctx!.putImageData(frame,0,0);
  }
  return {draw,dispose:()=>{raster=null;frame=null;projected.length=0;ctx.clearRect(0,0,canvas.width,canvas.height);}};
}
