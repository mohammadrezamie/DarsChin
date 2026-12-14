import {describe,it,expect} from 'vitest';
import {vachiQualityKeys,vachiRenderBudget} from '../src/brand/vachi-render-budget';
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
