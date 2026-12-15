import {describe,it,expect} from 'vitest';
import {buildVachiGarment,vachiGarmentIndices,vachiGarmentRadius,withVachiGarments} from '../src/brand/vachi-garment';
import {pashoHeroPose,pashoPose,buildMesh,type Vec3} from '../src/brand/pasho-model';
import {withVachiStage} from '../src/brand/vachi-stage';
import {readFileSync} from 'node:fs';
describe('VACHI continuous articulated clothing',()=>{
  it('creates bounded closed indexed surfaces at two resolutions with finite unit normals',()=>{
    for(const quality of ['full','low'] as const)for(const kind of ['sleeve','trouser'] as const){
      const chain:[Vec3,Vec3,Vec3]=[[0,0,0],[.15,-.31,.1],[.4,-.17,.23]];
      const m=buildVachiGarment(chain,kind,quality),size=m.vertices.length/6;
      expect(m.indices).toBe(vachiGarmentIndices(quality));
      expect(size).toBeLessThan(400);
      expect(Math.max(...m.indices)).toBeLessThan(size);
      expect(m.indices.length%3).toBe(0);
      const edges=new Map<string,number>();
      for(let i=0;i<m.indices.length;i+=3)for(let k=0;k<3;k++){
        const a=m.indices[i+k],b=m.indices[i+(k+1)%3],key=Math.min(a,b)+':'+Math.max(a,b);
        edges.set(key,(edges.get(key)??0)+1);
      }
      expect([...edges.values()].every(n=>n===2)).toBe(true);
      for(let i=0;i<m.vertices.length;i+=6){
        expect(Array.from(m.vertices.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
        expect(Math.hypot(m.vertices[i+3],m.vertices[i+4],m.vertices[i+5])).toBeCloseTo(1,5);
      }
      expect([...m.vertices.slice(-12,-9)]).toEqual([0,0,0]);
      const end=[...m.vertices.slice(-6,-3)];
      for(let j=0;j<3;j++)expect(end[j]).toBeCloseTo(chain[2][j],6);
    }
  });
  it('uses four actual continuous render surfaces without changing solved rig, props, floor or ordinary companion',()=>{
    for(const time of [0,.5,1.3,5.15,8,12])for(const quality of ['full','low'] as const){
      const pose=pashoHeroPose('welcome',time),scene=withVachiStage(pose,true);
      const copy=JSON.stringify(scene),render=withVachiGarments(scene,true,quality);
      expect(JSON.stringify(scene)).toBe(copy);
      expect(render.filter(p=>p.geometry)).toHaveLength(4);
      expect(render.length).toBe(scene.length-8);
      for(const s of [-1,1]){
        for(const name of ['elbow','forearm','knee','shin'])expect(render.some(p=>p.name===name+s)).toBe(false);
        for(const name of ['paw','wrist','ankle-cuff','cargo-pocket','shoe-sole'])expect(render.find(p=>p.name===name+s)).toBe(scene.find(p=>p.name===name+s));
      }
      expect(render.find(p=>p.name==='stage-deck')).toBe(scene.find(p=>p.name==='stage-deck'));
      const ordinary=pashoPose('welcome',time);expect(withVachiGarments(ordinary,false,quality)).toBe(ordinary);
      expect(withVachiGarments([],true,quality)).toEqual([]);
    }
  });
  it('keeps bounded vertex work even with richer continuous clothing and tests both paths',()=>{
    const pose=withVachiStage(pashoHeroPose('welcome',0,true),true);
    for(const quality of ['full','low'] as const){
      const before=pose.filter(p=>/^(sleeve|elbow|forearm|leg|knee|shin)-?1$/.test(p.name)).reduce((n,p)=>n+buildMesh(p.mesh,quality).length/6,0);
      const after=withVachiGarments(pose,true,quality).reduce((n,p)=>n+(p.geometry?.indices.length??0),0);
      expect(after).toBeLessThan(before);
    }
    const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8');
    for(const token of ['withVachiGarments','garmentBuffer','garmentElements','gl!.DYNAMIC_DRAW','part.geometry?.indices.length'])expect(gpu).toContain(token);
    for(const token of ['withVachiGarments','p.geometry??meshes.get(p.mesh)'])expect(cpu).toContain(token);
  });
  it('adds sculpted body and paws without changing the ordinary mesh identity',()=>{
    const a=pashoHeroPose('welcome',0,true),b=pashoPose('welcome',0,true);
    for(const name of ['paw1','paw-1','hoodie']){
      expect(a.find(p=>p.name===name)?.mesh).toBe(name==='hoodie'?'hoodie-body':'fox-paw');
      expect(b.find(p=>p.name===name)?.mesh).toBe('sphere');
    }
    for(const kind of ['fox-paw','hoodie-body'] as const){
      const m=buildMesh(kind);
      expect(m.length).toBeLessThan(30000);
      for(let i=0;i<m.length;i+=6)expect(Math.hypot(m[i+3],m[i+4],m[i+5])).toBeCloseTo(1,4);
    }
  });
});

it('places shallow drape and concentrated compression folds within the original radius budget',()=>{
 for(const kind of ['sleeve','trouser'] as const)for(let i=0;i<=100;i++)for(let j=0;j<24;j++){
  const t=i/100,theta=j*Math.PI/12,r=vachiGarmentRadius(kind,t,theta);
  expect(r).toBeGreaterThan(.085);expect(r).toBeLessThan(.20);
  expect(r).toBeCloseTo(vachiGarmentRadius(kind,t,theta+2*Math.PI),10);
 }
});
