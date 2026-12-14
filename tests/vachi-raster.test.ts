import {describe,it,expect} from 'vitest';
import {createVachiRaster,type RasterVertex} from '../src/brand/vachi-raster';
import {vachiRenderSize,vachiVertexColor} from '../src/brand/vachi-lighting';
const point=(x:number,y:number,z:number,r=255,g=0,b=0):RasterVertex=>({x,y,z,r,g,b});
describe('VACHI software depth and lighting',()=>{
  it('resolves actual depth independent of triangle submission order',()=>{
    const draw=(reverse:boolean)=>{
      const raster=createVachiRaster(16,16);
      const near=[point(2,2,2),point(14,2,2),point(2,14,2)] as const;
      const far=[point(2,2,1,0,0,255),point(14,2,1,0,0,255),point(2,14,1,0,0,255)] as const;
      if(reverse){raster.triangle(...near);raster.triangle(...far);}else{raster.triangle(...far);raster.triangle(...near);}
      return raster;
    };
    const a=draw(false),b=draw(true);
    expect(a.pixels).toEqual(b.pixels);
    expect([...a.pixels.slice((3*16+3)*4,(3*16+3)*4+4)]).toEqual([255,0,0,255]);
    expect(a.depth[3*16+3]).toBe(2);
    a.clear();expect(a.pixels.every(x=>x===0)).toBe(true);expect(a.depth[0]).toBe(-Infinity);
  });
  it('interpolates color and depth within a triangle, supports reversed winding and clips to the framebuffer',()=>{
    const a=createVachiRaster(16,16),b=createVachiRaster(16,16);
    const p=point(0,0,0),q=point(16,0,2,0,255,0),r=point(0,16,4,0,0,255);
    a.triangle(p,q,r);b.triangle(r,q,p);
    const i=4*16+4;
    expect(a.pixels[i*4]).toBeGreaterThan(0);
    expect(a.pixels[i*4+1]).toBeGreaterThan(0);
    expect(a.pixels[i*4+2]).toBeGreaterThan(0);
    expect(a.depth[i]).toBeCloseTo(1.6875);
    expect([...a.pixels.slice(i*4,i*4+4)]).toEqual([...b.pixels.slice(i*4,i*4+4)]);
    a.triangle(point(-100,-100,9),point(-50,-100,9),point(-100,-50,9));
    expect(a.depth[i]).toBeCloseTo(1.6875);
    expect(()=>createVachiRaster(441,1)).toThrow();
  });
  it('preserves aspect ratio and caps pixel cost',()=>{
    expect(vachiRenderSize(400,200,2,720)).toEqual({width:720,height:360});
    expect(vachiRenderSize(200,400,2,360)).toEqual({width:180,height:360});
    expect(vachiRenderSize(100,50,1,360)).toEqual({width:100,height:50});
    expect(vachiRenderSize(0,NaN,NaN,360)).toEqual({width:1,height:1});
  });
  it('has bounded tonal variation and material-dependent highlights',()=>{
    const base:[number,number,number]=[.7,.3,.1];
    // Compare materials near the specular half vector, not away from the narrow glossy lobe.
    const front=vachiVertexColor([-.21,.30,.93],base,.2),rough=vachiVertexColor([-.21,.30,.93],base,.95);
    expect(front[0]).toBeGreaterThan(rough[0]);
    expect(vachiVertexColor([0,1,0],base,.2)).not.toEqual(front);
    for(const color of [front,rough,vachiVertexColor([0,0,-1],base,.9)])expect(color.every(v=>Number.isFinite(v)&&v>=0&&v<=255)).toBe(true);
  });
});
