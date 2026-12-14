import {describe,it,expect} from 'vitest';
import {resolvePashoDock,railProgress,arrivalTravel,walkCycle,smoothStep} from '../src/brand/pasho-motion';
describe('reserved companion movement',()=>{
  it('follows bounded scroll fractions and honors placement and quiet workspace',()=>{
    expect([0,.31,.8].map(p=>resolvePashoDock('follow','guide',p))).toEqual(['top','middle','bottom']);
    expect(resolvePashoDock('follow','idle',1)).toBe('top');
    expect(resolvePashoDock('start','guide',1)).toBe('top');
    expect(resolvePashoDock('end','guide',0)).toBe('bottom');
    expect(resolvePashoDock('follow','guide',NaN)).toBe('top');
  });
  it('normalizes only geometry and safely handles a non-scrolling page',()=>{
    expect(railProgress(100,300,100)).toBe(.5);
    expect(railProgress(900,300,100)).toBe(1);
    expect(railProgress(-50,300,100)).toBe(0);
    expect(railProgress(5,100,100)).toBe(0);
  });
  it('eases travel and settles the gait without a discontinuity',()=>{
    expect(arrivalTravel(0)).toBeCloseTo(-.22);
    expect(arrivalTravel(.425)).toBeCloseTo(-.11);
    expect(arrivalTravel(.85)).toBeCloseTo(0);
    expect(arrivalTravel(0,true)).toBe(0);
    expect(walkCycle(.2).stride).not.toBe(0);
    expect(walkCycle(.85)).toEqual({stride:0,lift:0,bob:0});
    expect(walkCycle(.2,true)).toEqual(walkCycle(.85));
    expect(smoothStep(NaN)).toBe(0);
  });
});
