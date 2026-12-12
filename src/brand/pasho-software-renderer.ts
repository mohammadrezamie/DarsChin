import { buildMesh,pashoPose,meshKinds,type MeshKind } from './pasho-model';
import { centeredGaze,type Gaze } from './pasho-life';
import type { PashoMood } from './pasho-state';
import {withVachiStage,isFixedVachiStagePart,vachiSceneLayer} from './vachi-stage';
import { arrivalTravel } from './pasho-motion';
import { rotateModelPoint,surfaceFor,surfaceRoughness } from './vachi-spatial';

type Vertex={x:number;y:number;z:number;nx:number;ny:number;nz:number};
type Triangle={a:Vertex;b:Vertex;c:Vertex;z:number;fill:string;layer:number};
/** Low-resolution true triangle projection fallback for devices without WebGL. */
export function createPashoSoftwareRenderer(canvas:HTMLCanvasElement){
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const meshes=Object.fromEntries(meshKinds.map(kind=>[kind,buildMesh(kind,'low')])) as Record<MeshKind,Float32Array>;
  function draw(mood:PashoMood,time:number,yaw:number,reduced:boolean,gaze:Gaze=centeredGaze,stage=false){
    const w=Math.min(440,Math.max(1,Math.round(canvas.clientWidth))),h=Math.min(440,Math.max(1,Math.round(canvas.clientHeight)));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx!.clearRect(0,0,w,h);
    const aspect=w/h,cy=Math.cos(yaw),sy=Math.sin(yaw),travel=arrivalTravel(time,reduced||mood==='idle'||mood==='celebrate');
    const tris:Triangle[]=[];
    for(const p of withVachiStage(pashoPose(mood,time,reduced,gaze),stage)){
      const offset=isFixedVachiStagePart(p.name)?0:travel,layer=vachiSceneLayer(p.name);
      const v=meshes[p.mesh],pts:Vertex[]=[],roughness=surfaceRoughness[surfaceFor(p.name)];
      for(let i=0;i<v.length;i+=6){
        const xx=v[i]*p.scale[0],yy=v[i+1]*p.scale[1],zz=v[i+2]*p.scale[2];
        const rotated=rotateModelPoint([xx,yy,zz],p.pitch,p.roll);
        const rx=rotated[0]+p.center[0],ry=rotated[1]+p.center[1],rz=rotated[2]+p.center[2];
        const x=cy*rx+sy*rz,z=-sy*rx+cy*rz,f=1/(1-z*.1);
        const [rnx,rny,rnz]=rotateModelPoint([v[i+3]/p.scale[0],v[i+4]/p.scale[1],v[i+5]/p.scale[2]],p.pitch,p.roll);
        pts.push({x:((x*f+offset)/(1.65*Math.max(1,aspect))+1)*w/2,y:(1-(ry*f-.1)*Math.min(1,aspect)/1.82)*h/2,z,nx:cy*rnx+sy*rnz,ny:rny,nz:-sy*rnx+cy*rnz});
      }
      for(let i=0;i<pts.length;i+=3){
        const [a,b,c]=pts.slice(i,i+3),nx=a.nx+b.nx+c.nx,ny=a.ny+b.ny+c.ny,nz=a.nz+b.nz+c.nz,len=Math.hypot(nx,ny,nz)||1;
        if(nz<-.06)continue;
        const light=.50+.40*Math.max(0,(-.55*nx+.8*ny+nz)/(len*Math.hypot(.55,.8,1)));
        const rim=.10*Math.pow(1-Math.max(0,nz/len),2.4),spec=.12*(1-roughness)*Math.pow(Math.max(0,nz/len),15);
        const fill='rgb('+p.color.map(value=>Math.min(255,Math.round((value*light+rim+spec)*255))).join(',')+')';
        tris.push({a,b,c,z:(a.z+b.z+c.z)/3,fill,layer});
      }
    }
    tris.sort((a,b)=>a.layer-b.layer||a.z-b.z);
    for(const t of tris){ctx!.fillStyle=t.fill;ctx!.beginPath();ctx!.moveTo(t.a.x,t.a.y);ctx!.lineTo(t.b.x,t.b.y);ctx!.lineTo(t.c.x,t.c.y);ctx!.closePath();ctx!.fill();}
  }
  return {draw,dispose:()=>ctx.clearRect(0,0,canvas.width,canvas.height)};
}
