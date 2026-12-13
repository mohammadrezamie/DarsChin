import {describe,it,expect} from 'vitest';
import {landingChapters,landingChapterAt,landingReadFraction} from '../src/brand/landing-chapters';
describe('landing reading orientation',()=>{
  it('uses the last actual chapter before the reading line',()=>{
    const positions=landingChapters.map(({id},i)=>({id,top:i*300}));
    expect(landingChapterAt(positions,-20)).toBe('vc-intro');
    expect(landingChapterAt(positions,299)).toBe('vc-intro');
    expect(landingChapterAt(positions,300)).toBe('vc-studio');
    expect(landingChapterAt(positions,1020)).toBe('eligibility');
    expect(landingChapterAt(positions,9999)).toBe('vc-next');
    expect(landingChapterAt([],100)).toBe('vc-intro');
    expect(landingChapterAt([{id:'vc-studio',top:NaN}],100)).toBe('vc-intro');
    expect(new Set(landingChapters.map(c=>c.id)).size).toBe(9);
  });
  it('clamps reading fraction without claiming academic progress',()=>{
    expect(landingReadFraction(0,2000,500)).toBe(0);
    expect(landingReadFraction(-750,2000,500)).toBe(.5);
    expect(landingReadFraction(-1500,2000,500)).toBe(1);
    expect(landingReadFraction(-3000,2000,500)).toBe(1);
    expect(landingReadFraction(100,2000,500)).toBe(0);
    expect(landingReadFraction(NaN,100,100)).toBe(0);
    expect(landingReadFraction(0,0,500)).toBe(0);
  });
});
