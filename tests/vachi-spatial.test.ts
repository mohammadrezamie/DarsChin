import {describe,it,expect} from 'vitest';
import {rotateModelPoint,segmentPose,blinkOpenness,surfaceFor,surfaceRoughness,type XYZ} from '../src/brand/vachi-spatial';
import {pashoPose} from '../src/brand/pasho-model';
import {companionName} from '../src/brand/companion-name';
describe('VACHI spatial articulation and materials',()=>{
  it('aligns segment local Y with depth-bearing endpoints',()=>{
    for(const [a,b] of [[[0,0,0],[1,2,3]],[[1,2,3],[1,2,4]],[[0,0,0],[-1,-2,-3]]] as [XYZ,XYZ][]){
      const p=segmentPose(a,b),end=rotateModelPoint([0,p.length/2,0],p.pitch,p.roll);
      for(let i=0;i<3;i++)expect(end[i]+p.center[i]).toBeCloseTo(b[i]);
    }
  });
  it('has real depth movement and shared deterministic reduced-motion poses',()=>{
    const a=pashoPose('guide',2),b=pashoPose('thinking',2);
    expect(a.find(p=>p.name==='forearm1')?.pitch).not.toBe(b.find(p=>p.name==='forearm1')?.pitch);
    for(const part of [...a,...b])expect([part.pitch,part.roll,...part.center].every(Number.isFinite)).toBe(true);
    expect(pashoPose('guide',1,true)).toEqual(pashoPose('guide',9,true));
    expect(companionName.en).toBe('VACHI');
  });
  it('blinks smoothly and differentiates fur, cloth, and glossy eye materials',()=>{
    expect(blinkOpenness(5.15,false,false)).toBeCloseTo(.13);
    expect(blinkOpenness(5.08,false,false)).toBeGreaterThan(.13);
    expect(blinkOpenness(5.15,false,true)).toBe(1);
    expect(surfaceFor('forelock0')).toBe('fur');
    expect(surfaceFor('hoodie')).toBe('cloth');
    expect(surfaceRoughness[surfaceFor('eye1')]).toBeLessThan(surfaceRoughness[surfaceFor('hoodie')]);
  });
});
