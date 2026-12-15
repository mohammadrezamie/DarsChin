import type {Part,Vec3,MeshKind} from './pasho-model';
import {rotateModelPoint} from './vachi-spatial';
import {VACHI_PORTRAIT_EYE} from './vachi-eye-frame';

/** Original portrait-only details in the solved parent frame. */
export const VACHI_PORTRAIT_DETAIL_LIMIT=32;
const navy:Vec3=[.035,.075,.18],teal:Vec3=[.025,.47,.45],light:Vec3=[.96,.95,.88],amber:Vec3=[1,.49,.09];
export function withVachiPortraitDetail(parts:Part[]):Part[]{
  const byName=new Map(parts.map(p=>[p.name,p])),extra:Part[]=[];
  const attach=(parent:string,name:string,offset:Vec3,scale:Vec3,color:Vec3,mesh:MeshKind='box')=>{
    const p=byName.get(parent);
    if(!p)return;
    const d=rotateModelPoint(offset,p.pitch,p.roll);
    extra.push({name,mesh,center:[p.center[0]+d[0],p.center[1]+d[1],p.center[2]+d[2]],scale,color,roll:p.roll,pitch:p.pitch});
  };
  for(const s of [-1,1]){
    const iris=byName.get('eye-iris'+s);
    if(iris){
      const open=iris.scale[1]/VACHI_PORTRAIT_EYE.irisHalfHeight;
      attach(iris.name,'eye-secondary-glint'+s,[.028,-.035*open,.031],[.011,.012*open,.004],light,'sphere');
    }
    attach('shoe'+s,'shoe-welt'+s,[0,-.055,0],[.202,.018,.273],light,'sneaker-sole');
    attach('shoe'+s,'shoe-heel-tab'+s,[0,.135,-.18],[.062,.056,.031],amber);
    attach('shoe-panel'+s,'shoe-tongue'+s,[0,.080,-.018],[.073,.032,.083],navy);
    attach('shoe-panel'+s,'shoe-stitch-cross'+s,[0,.105,-.027],[.083,.009,.012],light);
    attach('wrist'+s,'wrist-rib'+s,[0,.019,0],[.128,.009,.128],teal,'disc');
    attach('cargo-pocket'+s,'cargo-flap'+s,[0,.067,.042],[.102,.031,.045],navy);
    attach('cargo-pocket'+s,'cargo-zipper'+s,[s*.059,.003,.069],[.012,.041,.013],amber);
    attach('headphone-cap'+s,'headphone-edge'+s,[0,0,.022],[.112,.122,.014],teal,'sphere');
    attach('headphone-inlay'+s,'headphone-accent'+s,[0,-.055,.019],[.034,.009,.009],light);
    attach('strap'+s,'strap-stitch'+s,[0,-.11,.066],[.026,.108,.007],teal);
    attach('strap-buckle'+s,'strap-buckle-inset'+s,[0,0,.019],[.038,.021,.009],navy);
  }
  attach('backpack','backpack-handle',[0,.48,-.01],[.15,.095,.075],navy,'arch');
  attach('backpack-pocket','backpack-pocket-flap',[0,.105,-.082],[.22,.035,.026],teal);
  attach('backpack-zip','backpack-zip-pull',[.12,-.035,-.028],[.027,.058,.018],amber);
  attach('pocket','pocket-welt',[0,.085,.047],[.23,.019,.016],teal);
  for(let i=0;i<3;i++)attach('hoodie','hoodie-hem-seam'+i,[0,-.35-i*.021,.17],[.28-i*.012,.008,.036],teal);
  return [...parts,...extra];
}
