import {describe,it,expect} from 'vitest';
import {vachiFacePoint,vachiFaceVertex,withVachiFace} from '../src/brand/vachi-face';
import {vachiCoatColor,vachiCoatMode,vachiFaceCreamWeight,VACHI_CREAM} from '../src/brand/vachi-coat';
import {buildMesh,pashoHeroPose,pashoPose,type Vec3} from '../src/brand/pasho-model';
import {withVachiGarments} from '../src/brand/vachi-garment';
import {readFileSync} from 'node:fs';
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
      for(const name of ['eye1','eye-1','eye-white1','eye-iris1','nose','signature-mouth','signature-teeth','sleeve1']){
        expect(draw.find(p=>p.name===name)).toBe(garments.find(p=>p.name===name));
      }
      for(const [name,mesh] of [['forelock2','groom-lock'],['ear1','groom-ear'],['signature-cheek-tuft1-0','groom-cheek']]){
        const original=garments.find(p=>p.name===name)!;
        expect(draw.find(p=>p.name===name)).toEqual({...original,mesh});
      }
      expect(draw.filter(p=>p.geometry)).toHaveLength(4);
      const ordinary=pashoPose('welcome',time);expect(withVachiFace(ordinary,false)).toBe(ordinary);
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
