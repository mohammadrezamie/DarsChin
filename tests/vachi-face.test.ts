import {describe,it,expect} from 'vitest';
import {vachiFacePoint,vachiFaceVertex,vachiFaceFrontDepth,withVachiFace} from '../src/brand/vachi-face';
import {vachiCoatColor,vachiCoatMode,vachiFaceCreamWeight,VACHI_CREAM} from '../src/brand/vachi-coat';
import {buildMesh,pashoHeroPose,pashoModelSheetPose,pashoPose,pashoProductPose,type Vec3} from '../src/brand/pasho-model';
import {withVachiGarments} from '../src/brand/vachi-garment';
import {readFileSync} from 'node:fs';
import {VACHI_PORTRAIT_EYE,vachiPortraitEyeFrame} from '../src/brand/vachi-eye-frame';
describe('VACHI continuous facial sculpture',()=>{
  it('creates a rounded integrated muzzle and preserves the rear skull and outward normals',()=>{
    for(let i=0;i<=24;i++)for(let j=0;j<=32;j++){
      const a=i*Math.PI/24,b=j*Math.PI/16,x=Math.sin(a)*Math.cos(b),y=Math.cos(a),z=Math.sin(a)*Math.sin(b);
      const {p,n}=vachiFaceVertex(x,y,z);
      expect(p.every(Number.isFinite)&&n.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...n)).toBeCloseTo(1,6);
      if(z<=0)expect(p[2]).toBeCloseTo(z*(.97+.035*y),8);
      expect(p[0]*n[0]+p[1]*n[1]+p[2]*n[2]).toBeGreaterThan(0);
    }
    const y=-.32,z=Math.sqrt(1-y*y);
    expect(vachiFacePoint(0,y,z)[2]).toBeGreaterThan(1.30);
    expect(vachiFacePoint(0,y,-z)[2]).toBeLessThan(-.8);
    for(const level of ['full','low'] as const){
      const mesh=buildMesh('portrait-face',level);
      expect(mesh.length%18).toBe(0);
      expect(mesh.length).toBeLessThan(30000);
    }
  });
  it('colors the connected muzzle and cheek surface without altering upper face or back',()=>{
    const orange:Vec3=[1,.43,.075];
    expect(vachiFaceCreamWeight([0,-.45,1.25])).toBe(1);
    expect(vachiFaceCreamWeight([0,.6,.7])).toBe(0);
    expect(vachiFaceCreamWeight([0,-.5,-.7])).toBe(0);
    expect(vachiCoatColor(orange,[0,-.45,1.25],4)).toEqual(VACHI_CREAM);
    expect(vachiCoatColor(orange,[0,.6,.7],4)).toEqual(orange);
    expect(vachiCoatMode('head',true)).toBe(4);
    expect(vachiCoatMode('head',false)).toBe(0);
    for(const x of [-.8,-.4,0,.4,.8]){
      let last=1;
      for(let j=0;j<=100;j++){
        const w=vachiFaceCreamWeight([x,-.75+j*.015,.75]);
        expect(w).toBeLessThanOrEqual(last+1e-10);
        expect(last-w).toBeLessThan(.12);last=w;
      }
    }
  });
  it('replaces only redundant cheek and muzzle shells, preserving attached expression and garment geometry',()=>{
    for(const time of [0,.5,1.3,4,5.15,8,12]){
      const raw=pashoHeroPose('welcome',time),garments=withVachiGarments(raw,true,'low'),draw=withVachiFace(garments,true);
      expect(draw.length).toBe(garments.length-12);
      expect(draw.find(p=>p.name==='head')?.mesh).toBe('portrait-face');
      expect(raw.find(p=>p.name==='head')?.mesh).toBe('fox-head');
      for(const name of ['sleeve1']){
        expect(draw.find(p=>p.name===name)).toBe(garments.find(p=>p.name===name));
      }
      for(const [name,mesh] of [['forelock2','groom-lock'],['ear1','groom-ear'],['signature-cheek-tuft1-0','groom-cheek']]){
        const original=garments.find(p=>p.name===name)!;
        expect(draw.find(p=>p.name===name)).toEqual({...original,mesh});
      }
      expect(draw.filter(p=>p.geometry)).toHaveLength(23);
      for(const name of ['eye1','eye-1','eye-white1','eye-iris1','nose','signature-mouth','signature-teeth']){
        const rendered=draw.find(p=>p.name===name)!,original=garments.find(p=>p.name===name)!;
        expect(rendered.center).toEqual(original.center);expect(rendered.scale).toEqual(original.scale);expect(rendered.geometry).toBeDefined();
      }
      const ordinary=pashoPose('welcome',time);expect(withVachiFace(ordinary,false)).toBe(ordinary);
    }
  });
  it('seats the neutral and reduced-motion mouth in the continuous muzzle shell',()=>{
    for(const pose of [pashoModelSheetPose(),pashoHeroPose('welcome',0,true),
      ...(['welcome','idle','guide','thinking','review','celebrate'] as const).map(mood=>pashoProductPose(mood,0,true))]){
      const head=pose.find(p=>p.name==='head')!,mouth=pose.find(p=>p.name==='signature-mouth')!;
      expect(head.pitch).toBe(0);
      expect(head.roll).toBe(0);
      const y=(mouth.center[1]-head.center[1])/head.scale[1];
      const surface=head.center[2]+head.scale[2]*vachiFacePoint(0,y,Math.sqrt(1-y*y))[2];
      expect(mouth.center[2]).toBeLessThan(surface);
      expect(mouth.center[2]+mouth.scale[2]).toBeGreaterThan(surface);
      expect(mouth.center[2]+mouth.scale[2]-surface).toBeLessThan(.035);
    }
  });
  it('inverts the visible front surface at fixtures spanning the eye and muzzle anchors',()=>{
    for(const x of [-.57,-.3,0,.3,.57])for(const y of [-.58,-.34,.1,.4,.64]){
      const z=Math.sqrt(1-x*x-y*y),p=vachiFacePoint(x,y,z);
      expect(vachiFaceFrontDepth(p[0],p[1])).toBeCloseTo(p[2],5);
    }
  });
  it('seats the brows and keeps a bounded layered eye profile in every neutral face',()=>{
    for(const pose of [pashoModelSheetPose(),pashoHeroPose('welcome',0,true),
      ...(['welcome','idle','guide','thinking','review','celebrate'] as const).map(mood=>pashoProductPose(mood,0,true))]){
      const head=pose.find(p=>p.name==='head')!;
      for(const side of [-1,1]){
        const sclera=pose.find(p=>p.name==='eye-white'+side)!,iris=pose.find(p=>p.name==='eye-iris'+side)!;
        const pupil=pose.find(p=>p.name==='eye'+side)!,brow=pose.find(p=>p.name==='brow'+side)!;
        const faceDepth=(part:{center:Vec3})=>{
          const x=(part.center[0]-head.center[0])/head.scale[0],y=(part.center[1]-head.center[1])/head.scale[1];
          const radius=Math.sqrt(1-y*y);
          let before=-radius,after=radius;
          for(let i=0;i<26;i++){
            const mid=(before+after)/2,z=Math.sqrt(Math.max(0,1-y*y-mid*mid));
            if(vachiFacePoint(mid,y,z)[0]<x)before=mid;else after=mid;
          }
          const t=(before+after)/2;
          return head.center[2]+head.scale[2]*vachiFacePoint(t,y,Math.sqrt(Math.max(0,1-y*y-t*t)))[2];
        };
        expect(sclera.center[2]).toBeLessThan(faceDepth(sclera));
        const forward=(part:{center:Vec3;scale:Vec3})=>part.center[2]+part.scale[2];
        expect(forward(sclera)).toBeGreaterThan(faceDepth(sclera)+.012);
        expect(forward(iris)).toBeGreaterThan(forward(sclera));
        expect(iris.center[2]-iris.scale[2]).toBeLessThan(forward(sclera)-.02);
        expect(pupil.center[2]-pupil.scale[2]).toBeLessThan(forward(iris)-.01);
        expect(forward(pupil)).toBeGreaterThan(forward(iris));
        expect(forward(pupil)-faceDepth(sclera)).toBeLessThan(.052);
        expect(Math.abs(brow.center[2]-faceDepth(brow))).toBeLessThan(.022);
        expect(brow.scale[1]).toBeLessThan(.018);
      }
    }
  });
  it('uses the same facial assembly and local color in the two real renderers',()=>{
    for(const file of ['src/brand/pasho-renderer.ts','src/brand/pasho-software-renderer.ts']){
      const source=readFileSync(file,'utf8');
      expect(source).toContain('withVachiFace(withVachiGarments');
      expect(source).toContain('vachiCoatMode');
    }
  });
});

describe('VACHI tilted optical frame',()=>{
 it('mirrors the open aperture and maintains gaze and lid registration while closing',()=>{
  for(const openness of [.13,.35,.7,1])for(const side of [-1,1]){
   const f=vachiPortraitEyeFrame(side,openness,[.6,-.4]);
   expect(f.roll*side).toBeCloseTo(VACHI_PORTRAIT_EYE.tilt);
   expect(Math.hypot(f.lid[0]-side*VACHI_PORTRAIT_EYE.x,f.lid[1]-VACHI_PORTRAIT_EYE.y)).toBeCloseTo(.122*openness);
   expect(Math.hypot(f.iris[0]-side*VACHI_PORTRAIT_EYE.x,f.iris[1]-VACHI_PORTRAIT_EYE.y)).toBeLessThan(.024*openness);
   expect(f.glint.every(Number.isFinite)).toBe(true);
  }
  expect(vachiPortraitEyeFrame(1,NaN,[NaN,NaN]).open).toBe(1);
 });
 it('keeps lid, white, pupil and iris at the same local angle in every actual pose',()=>{
  for(const mood of ['welcome','idle','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,1.1,4,5.15]){
   const pose=pashoProductPose(mood,t,false,[.6,-.4]);
   for(const side of [-1,1]){
    const get=(name:string)=>pose.find(p=>p.name===name+side)!;
    for(const name of ['eye-iris','eye','eye-lid','eye-glint'])expect(get(name).roll).toBeCloseTo(get('eye-white').roll,8);
    expect(get('eye-lid').center[2]+get('eye-lid').scale[2]).toBeLessThan(get('eye').center[2]+get('eye').scale[2]);
    expect(get('eye-white').scale[0]).toBeGreaterThan(get('eye-white').scale[1]);
   }
  }
  expect(pashoPose('welcome',0,true).find(p=>p.name==='eye-white1')?.mesh).toBe('sphere');
 });
});

it('inverts the continuous surface accurately across the whole front without relying on fixed attachment fixtures',()=>{
 for(let iy=0;iy<=80;iy++){
  const y=-.95+iy*1.9/80,r=Math.sqrt(1-y*y);
  for(let ix=1;ix<80;ix++){
   const sourceX=r*(-1+ix/40),z=Math.sqrt(Math.max(0,1-y*y-sourceX*sourceX)),p=vachiFacePoint(sourceX,y,z);
   expect(vachiFaceFrontDepth(p[0],y)).toBeCloseTo(p[2],8);
  }
  expect(vachiFaceFrontDepth(r*(.93+.12*y)+.01,y)).toBe(0);
 }
 expect(vachiFaceFrontDepth(NaN,0)).toBe(0);
 expect(vachiFaceFrontDepth(0,Infinity)).toBe(0);
});

it('broadens the integrated cheek while keeping the rear profile and front attachment inverse stable',()=>{
 const y=-.35,x=.58,z=Math.sqrt(1-x*x-y*y),p=vachiFacePoint(x,y,z);
 const formerWidth=x*(.93+.12*y+.16*z*z*Math.exp(-((x/.85)**2)-((y+.36)/.39)**2));
 expect(p[0]).toBeGreaterThan(formerWidth);
 expect(vachiFacePoint(x,y,-z)[0]).toBeCloseTo(x*(.93+.12*y),9);
 expect(vachiFaceFrontDepth(p[0],y)).toBeCloseTo(p[2],8);
 const pose=pashoModelSheetPose();
 for(const s of [-1,1]){
  const main=pose.find(p=>p.name==='cheek-tuft'+s)!;
  expect(main.scale[2]).toBeLessThan(.07);
  for(const j of [0,1])expect(pose.find(p=>p.name==='signature-cheek-tuft'+s+'-'+j)!.scale[2]).toBeLessThan(.06);
 }
});
