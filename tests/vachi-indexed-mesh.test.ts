import {describe,it,expect} from 'vitest';
import {indexVachiMesh} from '../src/brand/vachi-indexed-mesh';
import {buildMesh,meshKinds,pashoHeroPose} from '../src/brand/pasho-model';
import {withVachiStage} from '../src/brand/vachi-stage';
import {createVachiRaster,type RasterVertex} from '../src/brand/vachi-raster';
import {readFileSync} from 'node:fs';
describe('VACHI exact indexed mesh rendering',()=>{
  it('reconstructs every existing position and normal bit-for-bit at both resolutions',()=>{
    for(const quality of ['low','full'] as const)for(const kind of meshKinds){
      const original=buildMesh(kind,quality),{vertices,indices}=indexVachiMesh(original);
      const a=new Uint32Array(original.buffer,original.byteOffset,original.length),b=new Uint32Array(vertices.buffer);
      expect(indices.length).toBe(original.length/6);
      for(let i=0;i<indices.length;i++)for(let j=0;j<6;j++){
        if(a[i*6+j]!==b[indices[i]*6+j])throw Error(kind+' vertex '+i+' component '+j);
      }
      expect(vertices.length).toBeLessThanOrEqual(original.length);
    }
  });
  it('never welds coincident positions with distinct normals and rejects malformed geometry',()=>{
    const source=new Float32Array([0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1,0,0]);
    const mesh=indexVachiMesh(source);
    expect([...mesh.indices]).toEqual([0,1,0]);
    expect(mesh.vertices.length).toBe(12);
    expect(()=>indexVachiMesh(new Float32Array(17))).toThrow();
    source[0]=NaN;expect(()=>indexVachiMesh(source)).toThrow();
  });
  it('reduces actual signature scene vertex work and static geometry upload size',()=>{
    for(const quality of ['low','full'] as const){
      const shapes=new Map(meshKinds.map(k=>[k,indexVachiMesh(buildMesh(k,quality))]));
      let raw=0,indexed=0,rawBytes=0,indexedBytes=0;
      for(const p of withVachiStage(pashoHeroPose('welcome',0,true),true)){
        const m=shapes.get(p.mesh)!;raw+=m.indices.length;indexed+=m.vertices.length/6;
      }
      for(const m of shapes.values()){rawBytes+=m.indices.length*24;indexedBytes+=m.vertices.byteLength+m.indices.byteLength;}
      expect(indexed/raw).toBeLessThan(.45);
      expect(indexedBytes/rawBytes).toBeLessThan(.55);
    }
  });
  it('preserves raster pixels and depth when replaying the indexed triangle stream',()=>{
    const data=buildMesh('fox-head','low'),{vertices,indices}=indexVachiMesh(data);
    const a=createVachiRaster(64,64),b=createVachiRaster(64,64);
    const transform=(src:Float32Array,i:number):RasterVertex=>({x:32+src[i]*25,y:32-src[i+1]*25,z:src[i+2],r:128+src[i+3]*100,g:128+src[i+4]*100,b:128+src[i+5]*100});
    for(let i=0;i<data.length;i+=18)a.triangle(transform(data,i),transform(data,i+6),transform(data,i+12));
    const projected=Array.from({length:vertices.length/6},(_,i)=>transform(vertices,i*6));
    for(let i=0;i<indices.length;i+=3)b.triangle(projected[indices[i]],projected[indices[i+1]],projected[indices[i+2]]);
    expect(a.pixels).toEqual(b.pixels);expect(a.depth).toEqual(b.depth);
  });
  it('connects indexed buffers to both actual rendering paths',()=>{
    const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8');
    for(const token of ['indexVachiMesh(buildMesh(kind))','gl.ELEMENT_ARRAY_BUFFER','gl!.drawElements','gl!.UNSIGNED_SHORT','gl!.deleteBuffer(b)'])expect(gpu).toContain(token);
    for(const token of ["indexVachiMesh(buildMesh(kind,'low'))",'for(let i=0;i<v.length;i+=6)transform(i)','projected[indices[i]]'])expect(cpu).toContain(token);
  });
});
