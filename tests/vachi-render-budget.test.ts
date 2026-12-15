import {describe,it,expect} from 'vitest';
import {vachiQualityKeys,vachiRenderBudget,createVachiFrameLease,vachiCanvasInViewport} from '../src/brand/vachi-render-budget';
import {vachiRenderSize} from '../src/brand/vachi-lighting';
describe('student studio render quality budgets',()=>{
  it('preserves ordinary companion and balanced studio defaults',()=>{
    for(const quality of vachiQualityKeys){
      expect(vachiRenderBudget('webgl',false,quality)).toEqual({pixelCap:360,fps:30,dprCap:2});
      expect(vachiRenderBudget('software',false,quality)).toEqual({pixelCap:360,fps:12,dprCap:1});
    }
    expect(vachiRenderBudget('webgl',true)).toEqual({pixelCap:720,fps:30,dprCap:2});
    expect(vachiRenderBudget('software',true)).toEqual({pixelCap:360,fps:12,dprCap:1});
  });
  it('bounds actual pixel dimensions on extreme viewports and high-DPR devices',()=>{
    for(const mode of ['webgl','software'] as const)for(const quality of vachiQualityKeys){
      const b=vachiRenderBudget(mode,true,quality);
      for(const [w,h,dpr] of [[320,450,3],[1200,900,4],[Infinity,0,NaN],[1,1,1]]){
        const size=vachiRenderSize(w,h,Math.min(dpr,b.dprCap),b.pixelCap);
        expect(size.width).toBeGreaterThan(0);expect(size.height).toBeGreaterThan(0);
        expect(Math.max(size.width,size.height)).toBeLessThanOrEqual(b.pixelCap);
      }
    }
  });
  it('reduces actual frame and pixel budgets in economy and does not increase CPU detail cost',()=>{
    for(const mode of ['webgl','software'] as const){
      const eco=vachiRenderBudget(mode,true,'economy'),balanced=vachiRenderBudget(mode,true,'balanced');
      expect(eco.fps).toBeLessThan(balanced.fps);expect(eco.pixelCap).toBeLessThan(balanced.pixelCap);
    }
    expect(vachiRenderBudget('software',true,'detail')).toEqual(vachiRenderBudget('software',true,'balanced'));
    expect(vachiRenderBudget('webgl',true,'detail').pixelCap).toBe(960);
  });
});

it('coalesces dirty frames and rejects callbacks from cancelled or disposed leases',()=>{
 const callbacks=new Map<number,(now:number)=>void>();let next=0;
 const cancelled:number[]=[],drawn:number[]=[];
 const lease=createVachiFrameLease(callback=>{callbacks.set(++next,callback);return next;},id=>cancelled.push(id));
 lease.schedule(now=>drawn.push(now));lease.schedule(now=>drawn.push(now+100));
 expect(next).toBe(1);
 lease.cancel();lease.schedule(now=>{drawn.push(now);lease.schedule(n=>drawn.push(n));});
 callbacks.get(1)!(1);expect(drawn).toEqual([]);
 callbacks.get(2)!(2);expect(drawn).toEqual([2]);expect(next).toBe(3);
 callbacks.get(2)!(99);expect(drawn).toEqual([2]);
 lease.close();callbacks.get(3)!(3);lease.schedule(now=>drawn.push(now));
 expect(drawn).toEqual([2]);expect(cancelled).toEqual([1,3]);expect(next).toBe(3);
});

it('refuses zero-area or offscreen canvas paints before intersection callbacks arrive',()=>{
  const canvas=(left:number,top:number,width=160,height=160)=>({left,top,width,height,right:left+width,bottom:top+height});
  const visible=(rect:ReturnType<typeof canvas>)=>vachiCanvasInViewport(rect,390,844);
  for(const [x,y] of [[-160,0],[390,0],[0,-160],[0,844]])expect(visible(canvas(x,y))).toBe(false);
  for(const [x,y] of [[-159,0],[389,0],[0,-159],[0,843]])expect(visible(canvas(x,y))).toBe(true);
  expect(visible(canvas(50,50,0,160))).toBe(false);
  expect(visible(canvas(50,50,160,0))).toBe(false);
  expect(vachiCanvasInViewport(canvas(0,0),0,844)).toBe(false);
});
