import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('public landing visual and demand entry',()=>{
 it('exposes an explicit demand section and synthetic demo links without implying registration',()=>{
  const source=read('src/pages/landing-sections/DemandShowcaseSection.tsx');
  expect(source).toContain('publicDemoEnabled?');
  expect(source).toContain('/demo/student?tab=demand');
  expect(source).toContain('/demo/admin?tab=demand');
  expect(source).toContain("import.meta.env.VITE_STATIC_PREVIEW === 'true' && <Link");
  expect(source).toContain('نیازسنجی به معنی ثبت‌نام رسمی یا تضمین ارائهٔ درس نیست.');
  const landing=read('src/pages/Landing.tsx');
  expect(landing.indexOf('<DashboardShowcaseSection />')).toBeLessThan(landing.indexOf('<DemandShowcaseSection />'));
  expect(landing.indexOf('<SyncSection />')).toBeLessThan(landing.indexOf('<DemandShowcaseSection />'));
  expect(source).not.toContain('dc-demand-flow');
 });
 it('retains the shared feature color language and motion preferences',()=>{
  const css=read('src/index.css');
  expect(css).toContain('.dc-section-accent');
  expect(css).toContain('.dc-landing-panel');
  expect(css).toContain('prefers-reduced-motion: no-preference');
  expect(read('src/pages/landing-sections/SyncSection.tsx')).toContain('useReducedMotion()');
 });
});
