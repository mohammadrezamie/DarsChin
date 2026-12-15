import {describe,it,expect} from 'vitest';
import {pashoHeroPose,pashoPose,type Vec3} from '../src/brand/pasho-model';
import {rotateModelPoint} from '../src/brand/vachi-spatial';
import {vachiCoatColor,vachiCoatMode,vachiTailCreamWeight,vachiFaceCreamWeight,vachiCoatGLSL,VACHI_CREAM} from '../src/brand/vachi-coat';
import {resolveVachiDrawFrame} from '../src/brand/vachi-camera';
import {readFileSync} from 'node:fs';
describe('VACHI continuous coat and rooted tail',()=>{
  it('keeps a single moving portrait tail with invariant root relative to the breathing torso',()=>{
    for(const time of [0,.5,1.3,2,5.15,8,12]){
      const pose=pashoHeroPose('welcome',time),tail=pose.find(p=>p.name==='tail')!,hood=pose.find(p=>p.name==='hoodie')!;
      const end=rotateModelPoint([tail.scale[0],0,0],tail.pitch,tail.roll);
      expect(tail.center[0]+end[0]).toBeCloseTo(-.84+.72*Math.cos(.48),9);
      expect(tail.center[1]+end[1]-hood.center[1]).toBeCloseTo(-.16-.72*Math.sin(.48)+.20,9);
      expect(tail.center[2]+end[2]).toBeCloseTo(-.40,9);
      expect(pose.filter(p=>p.name.startsWith('tail'))).toHaveLength(1);
      expect(pashoPose('welcome',time).filter(p=>p.name.startsWith('tail'))).toHaveLength(2);
    }
  });
  it('uses a bounded smooth monotone cream transition that varies with fur direction',()=>{
    const orange:Vec3=[1,.43,.075];
    for(const y of [-.7,0,.7])for(const z of [-.5,0,.5]){
      let previous=1;
      for(let i=0;i<=200;i++){
        const point:Vec3=[-1+i*.01,y,z],w=vachiTailCreamWeight(point);
        expect(w).toBeGreaterThanOrEqual(0);expect(w).toBeLessThanOrEqual(previous+1e-10);
        expect(previous-w).toBeLessThan(.07);previous=w;
      }
      expect(vachiCoatColor(orange,[-1,y,z],1)).toEqual(VACHI_CREAM);
      expect(vachiCoatColor(orange,[1,y,z],1)).toEqual(orange);
    }
    expect(vachiTailCreamWeight([-.43,0,0])).not.toBe(vachiTailCreamWeight([-.43,.12,.17]));
  });
  it('keeps ear and iris markings local and ordinary colors unchanged',()=>{
    const orange:Vec3=[1,.43,.075],brown:Vec3=[.55,.29,.09];
    for(const name of ['tail','ear1','ear-1','eye-iris1','eye-iris-1','inner-ear1','tail-tip'])expect(vachiCoatMode(name,false)).toBe(0);
    expect(vachiCoatMode('tail',true)).toBe(1);
    expect(vachiCoatMode('ear-1',true)).toBe(2);
    expect(vachiCoatMode('eye-iris1',true)).toBe(3);
    expect(vachiCoatMode('inner-ear1',true)).toBe(0);
    expect(vachiCoatColor(orange,[0,1,0],2)[0]).toBeLessThan(orange[0]);
    expect(vachiCoatColor(brown,[0,0,1],3)).toEqual(brown);
    expect(vachiCoatColor(brown,[1,0,0],3)[0]).toBeLessThan(brown[0]);
    expect(vachiCoatColor(orange,[0,0,0],0)).toBe(orange);
  });
  it('wires coat rules into both rendering paths',()=>{
    const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8');
    const ordinary={mood:'welcome',time:0,reduced:false,stage:false,preset:'full',productPresentation:false} as const;
    expect(resolveVachiDrawFrame(ordinary).portrait).toBe(false);
    expect(resolveVachiDrawFrame({...ordinary,stage:true}).portrait).toBe(true);
    expect(resolveVachiDrawFrame({...ordinary,mood:'guide',stage:true}).portrait).toBe(false);
    expect(resolveVachiDrawFrame({...ordinary,mood:'guide',stage:true,productPresentation:true}).portrait).toBe(true);
    expect(resolveVachiDrawFrame({...ordinary,mood:'idle',review:'body'}).portrait).toBe(true);
    for(const renderer of [gpu,cpu])expect(renderer).toMatch(/\{camera,studio,portrait,travel\}\s*=\s*resolveVachiDrawFrame\(/);
    for(const token of ['vachiCoatGLSL','coatColor(uColor,vLocal,uCoatMode)','vachiCoatMode(part.name,portrait)'])expect(gpu).toContain(token);
    for(const token of ['vachiCoatColor(p.color','vachiCoatMode(p.name,portrait)'])expect(cpu).toContain(token);
  });
});

it('softens cream boundaries while preserving local pigment and matching shader constants',()=>{
 expect(vachiFaceCreamWeight([0,-.8,.7])).toBe(1);
 expect(vachiFaceCreamWeight([.7,.5,.7])).toBe(0);
 expect(vachiFaceCreamWeight([.6,-.6,-.5])).toBe(0);
 for(const x of [0,.3,.7])for(const z of [.2,.7]){
  let last=1;
  for(let i=0;i<=200;i++){
   const weight=vachiFaceCreamWeight([x,-1+i*.01,z]);
   expect(weight).toBeLessThanOrEqual(last+1e-10);last=weight;
  }
 }
 expect(vachiCoatGLSL).toContain('edge-.16,edge+.16');
 expect(vachiCoatGLSL).toContain('boundary-.115,boundary+.115');
});
