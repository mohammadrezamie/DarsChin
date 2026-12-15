import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {pashoPose} from '../src/brand/pasho-model';
describe('VAHEDCHI signature finish',()=>{
  it('uses varied hair silhouette and attached ear and headphone details',()=>{
    const pose=pashoPose('welcome',2), reduced=pashoPose('welcome',2,true);
    const hair=pose.filter(p=>/^forelock[0-4]$/.test(p.name));
    expect(hair).toHaveLength(5);
    expect(new Set(hair.map(p=>p.scale[1])).size).toBeGreaterThanOrEqual(4);
    for(const name of ['ear-inset1','headphone-pad1','headphone-inlay1','nose-glint'])expect(pose.some(p=>p.name===name)).toBe(true);
    for(const side of [-1,1]){
      const ear=pose.find(p=>p.name==='ear'+side)!,inner=pose.find(p=>p.name==='ear-inset'+side)!;
      expect(ear.roll).toBeCloseTo(inner.roll);
      expect(ear.pitch).toBeCloseTo(inner.pitch);
    }
    expect(reduced).toEqual(pashoPose('welcome',9,true));
    expect(pose.every(p=>p.center.every(Number.isFinite)&&p.scale.every(x=>Number.isFinite(x)&&x>0))).toBe(true);
  });
  it('keeps the original mini-planner outside the opt-in preview and preserves the feature anchor',()=>{
    const landing=readFileSync('src/pages/Landing.tsx','utf8');
    expect(landing).toContain('{!vahedchiLandingPreview&&<HeroSection');
    expect(landing).toContain("id={vahedchiLandingPreview?'hero':undefined}");
    expect(landing).toContain('<DashboardShowcaseSection />');
    const css=readFileSync('src/brand/vahedchi-landing.css','utf8');
    expect(css).toContain('.dark .vc-landing');
    expect(css).toContain('@media(prefers-reduced-motion:reduce)');
    expect(css).toContain('@media(forced-colors:active)');
  });
});
