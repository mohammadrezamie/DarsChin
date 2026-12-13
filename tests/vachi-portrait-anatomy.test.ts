import {describe,it,expect} from 'vitest';
import {pashoHeroPose,pashoPose,type Vec3} from '../src/brand/pasho-model';
import {vachiSignatureWink} from '../src/brand/vachi-expression';
import {VACHI_PORTRAIT_ARM_LENGTHS,VACHI_PORTRAIT_LEG_LENGTHS} from '../src/brand/vachi-rig';
import {VACHI_DECK_Y} from '../src/brand/vachi-stage';
const dist=(a:Vec3,b:Vec3)=>Math.hypot(...a.map((v,i)=>v-b[i]));
describe('VACHI portrait proportion and crossed sleeves',()=>{
  it('keeps longer portrait limb chains coherent and feet planted throughout the idle pose',()=>{
    for(const t of [0,.4,1,2.4,5.15,7.9,12]){
      const pose=pashoHeroPose('welcome',t),part=(name:string)=>pose.find(p=>p.name===name)!;
      const body=part('hoodie');
      for(const s of [-1,1]){
        const root:Vec3=[s*.39,body.center[1]+.20,.085],hip:Vec3=[s*.23,body.center[1]-.35,0];
        expect(dist(root,part('elbow'+s).center)).toBeCloseTo(VACHI_PORTRAIT_ARM_LENGTHS.upper,7);
        expect(dist(part('elbow'+s).center,part('paw'+s).center)).toBeCloseTo(VACHI_PORTRAIT_ARM_LENGTHS.lower,7);
        expect(dist(hip,part('knee'+s).center)).toBeCloseTo(VACHI_PORTRAIT_LEG_LENGTHS.upper,7);
        expect(dist(part('knee'+s).center,part('ankle-cuff'+s).center)).toBeCloseTo(VACHI_PORTRAIT_LEG_LENGTHS.lower,7);
        expect(part('forearm'+s).center[2]).toBeGreaterThan(body.scale[2]);
        expect(part('paw'+s).center[0]*s).toBeLessThan(0);
        const sole=part('shoe-sole'+s);
        expect(sole.center[1]-sole.scale[1]).toBeCloseTo(VACHI_DECK_Y,7);
      }
    }
  });
  it('keeps the reduced-motion and settled greeting eyes open, with only a bounded transient wink',()=>{
    for(const t of [0,4,8,80])expect(vachiSignatureWink(t,true)).toBe(1);
    expect(vachiSignatureWink(0,false)).toBe(1);expect(vachiSignatureWink(1.1,false)).toBeCloseTo(.14);expect(vachiSignatureWink(4,false)).toBe(1);
    for(const t of [0,4]){const pose=pashoHeroPose('welcome',t,true);expect(pose.find(p=>p.name==='eye-white1')!.scale[1]).toBeCloseTo(pose.find(p=>p.name==='eye-white-1')!.scale[1]);}
  });
  it('uses a narrower torso, smaller head, and wider upward-corner smile only in the portrait',()=>{
    const a=pashoHeroPose('welcome',0,true),b=pashoPose('welcome',0,true);
    const part=(name:string)=>a.find(p=>p.name===name)!;
    expect(part('head').scale[0]).toBeLessThan(b.find(p=>p.name==='head')!.scale[0]);
    expect(part('hoodie').scale[1]).toBeLessThan(b.find(p=>p.name==='hoodie')!.scale[1]);
    expect(part('signature-mouth').mesh).toBe('smile-arc');
    expect(part('signature-mouth').scale[0]).toBeGreaterThan(.15);
    expect(a.some(p=>p.name==='blush1')).toBe(false);
    expect(b.some(p=>p.name==='blush1')).toBe(true);
    expect(a).toEqual(pashoHeroPose('welcome',80,true));
  });
});
