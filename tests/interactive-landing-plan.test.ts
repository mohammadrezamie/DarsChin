import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
describe('interactive landing plan showcase',()=>{
 it('uses the existing domain conflict engine and native selection semantics',()=>{
  const hero=readFileSync('src/pages/landing-sections/HeroSection.tsx','utf8');
  expect(hero).toContain('detectPlanConflicts(selectedOfferings.map');
  expect(hero).toContain('aria-pressed={selected}');
  expect(hero).toContain('role="status" aria-live="polite"');
  expect(hero).toContain("start:'09:00', end:'11:00'");
  expect(hero).toContain('attendanceDays');
  const browser=readFileSync('scripts/browser-preview-smoke.mjs','utf8');
  expect(browser).toContain('01e-interactive-conflict');
  expect(browser).toContain('بدون تداخل کلاس در دادهٔ نمونه');
 });
});
