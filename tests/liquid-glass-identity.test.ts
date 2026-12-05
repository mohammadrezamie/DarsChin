import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
const css=readFileSync('src/index.css','utf8');
const read=(p:string)=>readFileSync(p,'utf8');
describe('bounded liquid glass identity',()=>{
 it('uses shared glass with readable fallbacks',()=>{
  expect(css).toContain('@supports ((backdrop-filter: blur(1px))');
  expect(css).toContain('prefers-reduced-transparency: reduce');
  expect(css).toContain('prefers-contrast: more');
  expect(css).toContain('--dc-glass-tint');
  expect(css).toContain('--dc-violet-ink');
  expect(css).toContain('--dc-aqua-ink');
 });
 it('uses the same text-free vector mark in installed app and navigation',()=>{
  expect(read('public/app-icon.svg')).not.toMatch(/<text\b|<image\b/);
  expect(read('src/components/BrandMark.tsx')).toContain("BASE_URL+'app-icon.svg'");
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx','src/pages/landing-sections/HeroSection.tsx'])expect(read(p)).toContain('<BrandMark');
 });
});
