import {describe,it,expect} from 'vitest';
import {buildVachiTexture,sampleVachiTexture,VACHI_TILE_SIZE,vachiTextureKinds,vachiMaterials,vachiBroadTone} from '../src/brand/vachi-materials';
import {surfaceFor,surfaceRoughness} from '../src/brand/vachi-spatial';
import {vachiVertexColor} from '../src/brand/vachi-lighting';
import {readFileSync} from 'node:fs';
describe('VACHI original material finish',()=>{
  it('generates deterministic bounded power-of-two mipmap-ready textures',()=>{
    expect(VACHI_TILE_SIZE&(VACHI_TILE_SIZE-1)).toBe(0);
    for(const kind of vachiTextureKinds){
      const a=buildVachiTexture(kind),b=buildVachiTexture(kind);
      expect(a).toEqual(b);expect(a.length).toBe(VACHI_TILE_SIZE**2*4);
      const tones=new Set<number>();
      for(let i=0;i<a.length;i+=4){tones.add(a[i]);expect(a[i+3]).toBe(255);}
      expect(tones.size).toBeGreaterThanOrEqual(kind==='smooth'?1:32);
    }
  });
  it('wraps continuously on both axes with distinct periodic material fields',()=>{
    for(const kind of vachiTextureKinds)for(const u of [.01,.37,.99])for(const v of [.02,.62,.98]){
      const a=sampleVachiTexture(kind,u,v),b=sampleVachiTexture(kind,u+1,v-1);
      expect(a[0]).toBeCloseTo(b[0],8);expect(a[1]).toBeCloseTo(b[1],8);
      expect(a.every(x=>Number.isFinite(x)&&x>=0&&x<=1)).toBe(true);
    }
    expect(sampleVachiTexture('fur',.17,.23)).not.toEqual(sampleVachiTexture('weave',.17,.23));
    expect(sampleVachiTexture('smooth',NaN,Infinity)).toEqual([.5,.5]);
  });
  it('assigns appropriate materials to the fox and accessories',()=>{
    for(const [name,kind] of [['head','fur'],['tail-tip','fur'],['hoodie','cloth'],['shoe-lace1','cloth'],['shoe-sole1','rubber'],['headphone-pad1','rubber'],['headphone-cap1','plastic'],['hoodie-badge','plastic'],['eye-iris1','eye'],['ear-inset1','paper']] as const)expect(surfaceFor(name)).toBe(kind);
    expect(vachiMaterials.fur.sheen).toBeGreaterThan(vachiMaterials.cloth.sheen);
    expect(vachiMaterials.eye.strength).toBe(0);
    expect(vachiBroadTone('fur',[0,1,0])).toBeGreaterThan(vachiBroadTone('fur',[0,-1,0]));
    for(const kind of Object.keys(vachiMaterials) as (keyof typeof vachiMaterials)[]){
      const c=vachiVertexColor([.6,.6,.1],[.7,.3,.1],surfaceRoughness[kind],kind,[.1,.4,.6]);
      expect(c.every(x=>Number.isFinite(x)&&x>=0&&x<=255)).toBe(true);
    }
  });
  it('uses mipmapped repeating textures and disposes resources with the renderer',()=>{
    const source=readFileSync('src/brand/pasho-renderer.ts','utf8');
    for(const s of ['gl.generateMipmap(gl.TEXTURE_2D)','gl.LINEAR_MIPMAP_LINEAR','gl.TEXTURE_WRAP_S,gl.REPEAT','gl!.deleteTexture(t)','materialSample()','vLocalNormal'])expect(source).toContain(s);
  });
});
