import {describe,it,expect} from 'vitest';
import {vachiGroomPoint,vachiGroomVertex,vachiGroomMesh,isRedundantVachiGroomLayer} from '../src/brand/vachi-groom';
import {vachiCoatColor,vachiCoatMode,vachiEarWeights,VACHI_CREAM} from '../src/brand/vachi-coat';
import {buildMesh,pashoHeroPose,pashoPose,type Vec3} from '../src/brand/pasho-model';
import {withVachiFace} from '../src/brand/vachi-face';
import {readFileSync} from 'node:fs';

describe('VACHI coherent portrait grooming and optical finish',()=>{
  it('builds three bounded closed original surfaces with finite normals at both resolutions',()=>{
    for(const kind of ['groom-ear','groom-lock','groom-cheek'] as const){
      for(const quality of ['full','low'] as const){
        const m=buildMesh(kind,quality);expect(m.length%18).toBe(0);expect(m.length).toBeLessThan(30000);
        for(let i=0;i<m.length;i+=6){
          expect(Array.from(m.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
          expect(Math.hypot(m[i+3],m[i+4],m[i+5])).toBeCloseTo(1,5);
        }
      }
      for(const y of [-1,-.5,0,.5,1]){
        const v=vachiGroomVertex(kind,0,y,Math.sqrt(1-y*y));expect(v.p[1]).toBe(y);
      }
    }
    const ear=vachiGroomPoint('groom-ear',0,0,1);
    expect(ear[2]).toBeLessThan(.65);
    expect(vachiGroomPoint('groom-lock',0,1,0)[0]).toBeGreaterThan(.25);
    expect(vachiGroomPoint('groom-lock',0,-1,0)[0]).toBe(0);
  });
  it('paints pink ear cavity, cream edge, dark tip, directional hair and iris on the actual surface',()=>{
    const orange:Vec3=[1,.43,.075],brown:Vec3=[.55,.29,.09];
    const center=vachiEarWeights([0,0,.5]),edge=vachiEarWeights([.45,0,.5]);
    expect(center.pink).toBeGreaterThan(.9);expect(edge.pink).toBeLessThan(.1);
    expect(vachiEarWeights([0,0,-.5]).inner).toBe(0);
    expect(vachiCoatColor(orange,[0,0,-.5],2)).toEqual(orange);
    expect(vachiCoatColor(orange,[0,0,.5],2)[2]).toBeGreaterThan(.2);
    expect(vachiCoatColor(orange,[0,1,0],2)[0]).toBeLessThan(1);
    expect(vachiCoatColor(orange,[0,-1,0],5)[0]).toBeLessThan(1);
    expect(vachiCoatColor(orange,[0,.6,.5],5)).not.toEqual(vachiCoatColor(orange,[.3,.6,.5],5));
    expect(vachiCoatColor(brown,[.5,0,.5],3)).not.toEqual(vachiCoatColor(brown,[0,.5,.5],3));
    for(const mode of [0,1,2,3,4,5] as const)for(const x of [-1,-.5,0,.5,1])for(const y of [-1,0,1]){
      expect(vachiCoatColor(orange,[x,y,.4],mode).every(n=>Number.isFinite(n)&&n>=0&&n<=1)).toBe(true);
    }
    expect(VACHI_CREAM[0]).toBe(1);
  });
  it('preserves animated attachment transforms and removes only redundant portrait shells',()=>{
    for(const time of [0,.5,1.3,4,5.15,8,12]){
      const raw=pashoHeroPose('welcome',time),draw=withVachiFace(raw,true);
      expect(draw.length).toBe(raw.length-12);
      for(const original of raw){
        const replacement=vachiGroomMesh(original.name);
        if(replacement)expect(draw.find(p=>p.name===original.name)).toEqual({...original,mesh:replacement});
        if(isRedundantVachiGroomLayer(original.name))expect(draw.some(p=>p.name===original.name)).toBe(false);
      }
      expect(draw.find(p=>p.name==='eye-iris1')?.center).toEqual(raw.find(p=>p.name==='eye-iris1')?.center);
      expect(draw.find(p=>p.name==='eye-iris1')?.geometry).toBeDefined();
      const ordinary=pashoPose('welcome',time);expect(withVachiFace(ordinary,false)).toBe(ordinary);
      expect(vachiCoatMode('forelock0',false)).toBe(0);
      expect(vachiCoatMode('forelock0',true)).toBe(5);
    }
  });
  it('keeps composition review isolated, responsive and tested using actual GPU and CPU paths',()=>{
    const css=readFileSync('src/brand/vahedchi-product.css','utf8'),smoke=readFileSync('scripts/browser-vachi-product-review.mjs','utf8');
    for(const x of ['data-character-review=true','--vh-review-ink','max-width:290px','minmax(0,1.18fr)'])expect(css).toContain(x);
    for(const x of ['narrow-software','sceneWidth','mode,\'software\'','actor.png','tablet'])expect(smoke).toContain(x);
    for(const file of ['scripts/build-pages-preview.mjs','scripts/build-vercel-brand-preview.mjs'])expect(readFileSync(file,'utf8')).toContain("VITE_VAHEDCHI_CHARACTER_REVIEW:'false'");
  });
});

it('sweeps the closed forelock from a rooted base into a narrow tip, without increasing the mesh budget',()=>{
 const root=vachiGroomPoint('groom-lock',0,-1,0),tip=vachiGroomPoint('groom-lock',0,1,0);
 expect(root).toEqual([0,-1,0]);expect(tip[0]).toBeGreaterThan(.38);expect(tip[2]).toBeLessThan(-.3);
 const w=(y:number)=>{const x=Math.sqrt(1-y*y);return vachiGroomPoint('groom-lock',x,y,0)[0]-vachiGroomPoint('groom-lock',-x,y,0)[0];};
 expect(w(.65)).toBeLessThan(w(-.65)*.5);
 for(const t of [0,.5,1.3,4]){
  const pose=pashoHeroPose('welcome',t);
  const locks=pose.filter(p=>/^forelock[0-4]$/.test(p.name));
  expect(locks).toHaveLength(5);expect(locks.every(p=>p.roll<0)).toBe(true);
 }
});

it('keeps the more swept forelock rooted and limits groove variation without new mesh parts',()=>{
 const center=vachiGroomPoint('groom-lock',0,1,0);
 expect(center[0]).toBeCloseTo(.46,6);
 expect(vachiGroomPoint('groom-lock',0,-1,0)).toEqual([0,-1,0]);
 expect(vachiGroomPoint('groom-cheek',0,-1,0)).toEqual([0,-1,0]);
 for(const kind of ['groom-lock','groom-cheek'] as const){
  const upper=vachiGroomVertex(kind,.25,.5,Math.sqrt(1-.25**2-.5**2));
  expect(upper.p.every(Number.isFinite)).toBe(true);
  expect(Math.hypot(...upper.n)).toBeCloseTo(1,8);
 }
});
