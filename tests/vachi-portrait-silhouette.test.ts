import {describe,it,expect} from 'vitest';
import {buildMesh,pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {VACHI_DECK_Y} from '../src/brand/vachi-stage';
describe('VACHI portrait silhouette refinement',()=>{
  it('sculpts the shoe, eye and fabric with finite closed geometry and normalized normals',()=>{
    for(const kind of ['sneaker','almond-eye','fabric-limb'] as const)for(const level of ['full','low'] as const){
      const mesh=buildMesh(kind,level);
      expect(mesh.length%18).toBe(0);
      expect(mesh.length).toBeLessThan(30000);
      for(let i=0;i<mesh.length;i+=6){
        expect(Array.from(mesh.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
        expect(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])).toBeCloseTo(1,4);
      }
    }
  });
  it('keeps new shapes in the portrait and preserves sole contact and articulation',()=>{
    for(const time of [0,.5,1.3,5.15,8,12]){
      const pose=pashoHeroPose('welcome',time),ordinary=pashoPose('welcome',time);
      const get=(name:string)=>pose.find(p=>p.name===name)!;
      expect(get('leg-waist').center[1]).toBeCloseTo(get('hoodie').center[1]-.325);
      expect(ordinary.some(p=>p.name==='leg-waist')).toBe(false);
      for(const s of [-1,1]){
        for(const [name,kind] of [['shoe','sneaker'],['shoe-panel','sneaker-upper'],['eye-white','almond-eye'],['leg','fabric-limb'],['shin','fabric-limb'],['sleeve','fabric-limb'],['forearm','fabric-limb']])expect(get(name+s).mesh).toBe(kind);
        expect(get('knee'+s).scale[0]).toBeLessThan(get('shin'+s).scale[0]);
        const sole=get('shoe-sole'+s);
        expect(sole.center[1]-sole.scale[1]).toBeCloseTo(VACHI_DECK_Y,7);
        expect(ordinary.find(p=>p.name==='shoe'+s)?.mesh).toBe('box');
      }
      expect(new Set(pose.map(p=>p.name)).size).toBe(pose.length);
    }
    expect(pashoHeroPose('welcome',0,true)).toEqual(pashoHeroPose('welcome',120,true));
  });
});
