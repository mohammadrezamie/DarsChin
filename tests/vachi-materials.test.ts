import assert from 'node:assert/strict';
import {describe,it,expect} from 'vitest';
import {buildVachiTexture,sampleVachiTexture,VACHI_TILE_SIZE,vachiTextureKinds,vachiMaterials,vachiBroadTone} from '../src/brand/vachi-materials';
import {surfaceFor,surfaceRoughness} from '../src/brand/vachi-spatial';
import {vachiVertexColor} from '../src/brand/vachi-lighting';
import {readFileSync} from 'node:fs';
import {vachiSoftHighlight,vachiStudioFinish} from '../src/brand/vachi-studio-light';
describe('VACHI original material finish',()=>{
  it('generates deterministic bounded power-of-two mipmap-ready textures',()=>{
    expect(VACHI_TILE_SIZE&(VACHI_TILE_SIZE-1)).toBe(0);
    for(const kind of vachiTextureKinds){
      const a=buildVachiTexture(kind),b=buildVachiTexture(kind);
      // Compare the complete typed arrays and inspect every alpha byte
      // without allocating a JavaScript test matcher for each texel.
      assert.deepEqual(a,b,kind+': exact deterministic RGBA bytes');
      assert.equal(a.length,VACHI_TILE_SIZE**2*4,kind+': exact texture dimensions');
      const tones=new Set<number>();
      for(let i=0;i<a.length;i+=4){
        tones.add(a[i]);
        if(a[i+3]!==255)assert.fail(kind+': expected opaque alpha at texel '+i/4);
      }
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
  it('packs exactly the periodic signed tone derivative into the existing blue channel',()=>{
    for(const kind of vachiTextureKinds){
      const size=VACHI_TILE_SIZE,data=buildVachiTexture(kind),slopes=new Set<number>();
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const i=(y*size+x)*4,left=data[(y*size+(x+size-1)%size)*4],right=data[(y*size+(x+1)%size)*4];
        const expected=128+Math.round(127*Math.max(-1,Math.min(1,3*(right-left)/255)));
        if(data[i+2]!==expected)throw Error('Incorrect wrapped slope at '+x+','+y);
        slopes.add(data[i+2]);
      }
      if(kind==='smooth')expect([...slopes]).toEqual([128]);else expect(slopes.size).toBeGreaterThan(10);
    }
    expect(vachiMaterials.fur.relief).toBeGreaterThan(vachiMaterials.cloth.relief);
    expect(vachiMaterials.eye.relief).toBe(0);
  });
  it('compresses bright studio highlights without clipping individual channels or shifting ratios',()=>{
    const low:[number,number,number]=[.7,.3,.2];
    expect(vachiSoftHighlight(low)).toBe(low);
    let last=.82;
    for(const x of [.82,.83,.9,1,1.2,2,4]){
      const out=vachiSoftHighlight([x,x*.55,x*.25]);
      expect(out[0]).toBeGreaterThanOrEqual(last);
      expect(out[0]).toBeLessThanOrEqual(1);
      expect(out[1]/out[0]).toBeCloseTo(.55,10);
      expect(out[2]/out[0]).toBeCloseTo(.25,10);
      last=out[0];
    }
    const base:[number,number,number]=[1,.4,.2],lit:[number,number,number]=[1.2,.7,.4];
    expect(vachiStudioFinish([0,0,1],base,lit,false)).toBe(lit);
    expect(vachiStudioFinish([0,0,1],base,lit,true,1)).toEqual(base);
  });
  it('uses mipmapped repeating textures and disposes resources with the renderer',()=>{
    const source=readFileSync('src/brand/pasho-renderer.ts','utf8');
    for(const s of ['gl.generateMipmap(gl.TEXTURE_2D)','gl.LINEAR_MIPMAP_LINEAR','gl.TEXTURE_WRAP_S,gl.REPEAT','gl!.deleteTexture(t)','materialSample()','vLocalNormal','uRelief','decodeSlope','softHighlight','grain-n*dot(n,grain)'])expect(source).toContain(s);
  });
});
