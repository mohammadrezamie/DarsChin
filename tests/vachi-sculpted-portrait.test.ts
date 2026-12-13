import {describe,it,expect} from 'vitest';
import {buildMesh,pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {sampleVachiTexture,buildVachiTexture,VACHI_TILE_SIZE} from '../src/brand/vachi-materials';
import {surfaceFor} from '../src/brand/vachi-spatial';

describe('VACHI sculpted portrait and multiscale fur',()=>{
  it('builds finite closed rounded meshes with outward unit normals at both quality levels',()=>{
    for(const kind of ['expression-arc','plush-tail','smile-arc'] as const)for(const quality of ['full','low'] as const){
      const mesh=buildMesh(kind,quality);
      expect(mesh.length%18).toBe(0);
      expect(mesh.length).toBeLessThan(30000);
      for(let i=0;i<mesh.length;i+=6){
        expect(Array.from(mesh.subarray(i,i+6)).every(Number.isFinite)).toBe(true);
        expect(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])).toBeCloseTo(1,4);
      }
    }
    const tail=buildMesh('plush-tail'),old=buildMesh('tail');
    expect(tail).not.toEqual(old);
    const xs=Array.from(tail).filter((_,i)=>i%6===0);
    expect(Math.max(...xs)).toBeCloseTo(1);
    expect(Math.min(...xs)).toBeCloseTo(-1);
  });
  it('preserves the original companion and uses curved parts only for the signature',()=>{
    for(const time of [0,.5,2,7.8,12]){
      const pose=pashoHeroPose('welcome',time);
      for(const name of ['tail','tail-tip'])expect(pose.find(p=>p.name===name)?.mesh).toBe('plush-tail');
      for(const name of ['brow1','brow-1','eye-lid1','eye-lid-1'])expect(pose.find(p=>p.name===name)?.mesh).toBe('expression-arc');
      expect(pose.find(p=>p.name==='signature-mouth')?.mesh).toBe('smile-arc');
      const tail=pose.find(p=>p.name==='tail')!,tip=pose.find(p=>p.name==='tail-tip')!;
      expect(tail.pitch).toBe(tip.pitch);
      expect(tail.roll).toBe(tip.roll);
      expect(pashoPose('welcome',time).find(p=>p.name==='tail')?.mesh).toBe('tail');
      expect(pashoPose('welcome',time).find(p=>p.name==='brow1')?.mesh).toBe('sphere');
    }
    expect(pashoHeroPose('welcome',2,true)).toEqual(pashoHeroPose('welcome',90,true));
    expect(surfaceFor('eye-lid1')).toBe('paper');
    expect(surfaceFor('backpack-zip-pull')).toBe('plastic');
  });
  it('keeps layered fur periodic, directional, bounded and deterministic',()=>{
    for(const u of [.012,.19,.52,.97])for(const v of [.03,.37,.81,.99]){
      const x=sampleVachiTexture('fur',u,v),y=sampleVachiTexture('fur',u+1,v+1);
      expect(x[0]).toBeCloseTo(y[0],8);expect(x[1]).toBeCloseTo(y[1],8);
      expect(x.every(z=>z>=0&&z<=1&&Number.isFinite(z))).toBe(true);
    }
    const texture=buildVachiTexture('fur');
    expect(texture.length).toBe(VACHI_TILE_SIZE**2*4);
    expect(texture).toEqual(buildVachiTexture('fur'));
  });
});
