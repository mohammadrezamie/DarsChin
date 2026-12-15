import {describe,it,expect} from 'vitest';
import {resolveVachiDrawFrame,vachiCameraFrame,vachiCameraKeys,vachiProjectPoint,VACHI_STUDIO_PITCH} from '../src/brand/vachi-camera';
import {vachiCameraPoint} from '../src/brand/vachi-studio-light';
import {readFileSync} from 'node:fs';
describe('VACHI camera studio',()=>{
  it('preserves ordinary companion and original full portrait projection',()=>{
    for(const preset of vachiCameraKeys)expect(vachiCameraFrame(false,preset)).toEqual({pitch:0,zoom:1,focusY:0});
    expect(vachiCameraFrame(true)).toEqual({pitch:VACHI_STUDIO_PITCH,zoom:1,focusY:0});
    const [x,y]=vachiProjectPoint([.4,.7,.2],.1,.8,vachiCameraFrame(true));
    expect(x).toBeCloseTo((.4/(1-.02)+.1)/1.65);
    expect(y).toBeCloseTo((.7/(1-.02)-.1)*.8/1.82);
  });
  it('has a bounded camera, genuine closer framing, and rigid elevated rotation',()=>{
    const full=vachiCameraFrame(true,'full'),portrait=vachiCameraFrame(true,'portrait'),above=vachiCameraFrame(true,'elevated');
    expect(portrait.zoom).toBeGreaterThan(full.zoom);
    expect(portrait.focusY).toBeGreaterThan(0);
    expect(above.pitch).toBeGreaterThan(full.pitch);
    for(const preset of vachiCameraKeys){
      const p=vachiCameraPoint([.3,.8,.2],.4,true,preset);
      expect(Math.hypot(...p)).toBeCloseTo(Math.hypot(.3,.8,.2),10);
      for(const aspect of [.6,1,1.8])expect(vachiProjectPoint(p,0,aspect,vachiCameraFrame(true,preset)).every(Number.isFinite)).toBe(true);
    }
    expect(vachiProjectPoint([.4,.7,.2],0,1,portrait)[0]).toBeGreaterThan(vachiProjectPoint([.4,.7,.2],0,1,full)[0]);
  });
  it('uses neutral orthographic frames independent of studio, pose, time and customer presets',()=>{
    for(const review of ['body','head'] as const){
      const quiet=resolveVachiDrawFrame({mood:'idle',time:0,reduced:true,stage:false,preset:'full',productPresentation:false,review});
      for(const preset of vachiCameraKeys){
        const staged=resolveVachiDrawFrame({mood:'guide',time:30,reduced:false,stage:true,preset,productPresentation:true,review});
        expect(staged).toEqual(quiet);
      }
      expect(quiet.studio).toBe(false);
      expect(quiet.travel).toBe(0);
      expect(quiet.camera.orthographic).toBe(true);
      expect(quiet.camera.pitch).toBe(0);
    }
    const live={mood:'guide',time:0,reduced:false,stage:true,preset:'elevated',productPresentation:false} as const;
    expect(resolveVachiDrawFrame(live)).toEqual({studio:true,portrait:false,camera:vachiCameraFrame(true,'elevated'),travel:-.22});
    expect(resolveVachiDrawFrame({...live,productPresentation:true}).travel).toBe(0);
  });
  it('uses shared framing without engine recreation on view change',()=>{
    const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8'),ui=readFileSync('src/brand/Pasho3D.tsx','utf8');
    for(const s of [gpu,cpu])expect(s).toMatch(/\bresolveVachiDrawFrame\(/);
    expect(gpu).toContain('uZoom');expect(gpu).toContain('uFocusY');expect(cpu).toContain('vachiProjectPoint(point,offset,aspect,camera)');
    expect(ui).toContain('stage,camera.current');expect(ui).toContain('const stage=interactive||presentation');expect(ui).toContain('aria-pressed={view===key}');
  });
});
