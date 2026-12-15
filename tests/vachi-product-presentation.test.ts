import {describe,it,expect} from 'vitest';
import {isVahedchiCharacterReview,isVahedchiDraftActor} from '../src/brand/vahedchi-preview';
import {VACHI_PRESENTATION_SECONDS,vachiPresentationCanRun,vachiPresentationTime} from '../src/brand/vachi-presentation';
import {readFileSync} from 'node:fs';
describe('VACHI private product composition and finite greeting',()=>{
  it('requires explicit static, brand and review flags and excludes research lab',()=>{
    for(const a of ['true','false',undefined])for(const b of ['true','false',undefined])for(const c of ['true','false',undefined])for(const d of ['true','false',undefined]){
      expect(isVahedchiCharacterReview(a,b,c,d)).toBe(a==='true'&&b==='true'&&c!=='true'&&d==='true');
    }
    for(const p of ['scripts/build-pages-preview.mjs','scripts/build-vercel-brand-preview.mjs'])expect(readFileSync(p,'utf8')).toContain("VITE_VAHEDCHI_CHARACTER_REVIEW:'false'");
  });
  it('bounds greeting time and does not change ordinary research playback',()=>{
    expect(VACHI_PRESENTATION_SECONDS).toBeLessThan(5);
    for(const t of [0,.5,1,3.999]){expect(vachiPresentationTime(t,true)).toBe(t);expect(vachiPresentationCanRun(t,true)).toBe(true);}
    for(const t of [4,5,50]){expect(vachiPresentationTime(t,true)).toBe(4);expect(vachiPresentationCanRun(t,true)).toBe(false);expect(vachiPresentationTime(t,false)).toBe(t);expect(vachiPresentationCanRun(t,false)).toBe(true);}
    expect(vachiPresentationTime(-1,true)).toBe(0);
    expect(vachiPresentationTime(NaN,true)).toBe(0);
  });
  it('separates rendering the portrait from research-only controls and local pointer input',()=>{
    const ui=readFileSync('src/brand/Pasho3D.tsx','utf8'),landing=readFileSync('src/pages/VahedchiProductLanding.tsx','utf8'),portrait=readFileSync('src/brand/VachiProductPortrait.tsx','utf8');
    for(const token of ['const stage=interactive||presentation','ready&&!presentation','ready&&interactive&&!presentation','if(presentation)return','vachiPresentationCanRun(phase(),presentation)'])expect(ui).toContain(token);
    expect(landing).toContain('React.lazy');expect(landing).toContain('publicDemoEnabled&&(vahedchiDraftActor||vahedchiCharacterReview)');
    expect(portrait).toContain('Pasho3D presentation');expect(portrait).not.toContain('interactive');
    expect(portrait).not.toContain('<button');
  });
});


it('keeps the developing actor confined to explicitly synthetic product drafts',()=>{
 for(const a of ['true','false',undefined])for(const b of ['true','false',undefined])for(const c of ['true','false',undefined])for(const d of ['true','false',undefined])expect(isVahedchiDraftActor(a,b,c,d)).toBe(a==='true'&&b==='true'&&c!=='true'&&d==='true');
 expect(readFileSync('scripts/build-operational-phase-one.mjs','utf8')).toContain("VITE_VAHEDCHI_PRODUCT_DRAFT:'false'");
 expect(readFileSync('scripts/build-vercel-brand-preview.mjs','utf8')).toContain("VITE_VAHEDCHI_PRODUCT_DRAFT:'true'");
});

it('binds draw eligibility to the current renderer lease and actual intersection',()=>{
 const ui=readFileSync('src/brand/Pasho3D.tsx','utf8');
 expect(ui).toContain('activeSession.current===session');
 expect(ui).toContain("visible=typeof IntersectionObserver==='undefined'");
 expect(ui).toContain('const canDraw=()=>ownsRenderer()&&visible&&!document.hidden');
 expect(ui).toContain('if(next===visible)return');
 expect(ui).toContain('if(canDraw()&&canvasVisibleNow())');
 expect(ui).toContain('if(now-last>=interval&&canvasVisibleNow())');
 expect(ui).toContain('frames.close()');
 expect(ui).not.toContain('setEngine(');
 expect(ui).not.toContain('setMode(');
});
