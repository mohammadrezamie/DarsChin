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
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx','src/pages/landing-sections/HeroSection.tsx','src/pages/auth/Login.tsx','src/pages/auth/Register.tsx'])expect(read(p)).toContain('<BrandMark');
 });
 it('keeps brand lettering live and the artwork independent of language',()=>{
  const svg=read('public/app-icon.svg');
  expect(svg).not.toMatch(/<text\b|<image\b|<foreignObject\b|[\u0600-\u06ff]/);
  expect(svg).toContain('viewBox="0 0 96 96"');
  expect(svg).toContain('width="96" height="96"');
  const wordmark=read('src/components/BrandWordmark.tsx');
  expect(wordmark).toContain('lang="fa" dir="rtl"');
  expect(wordmark).toContain('>درس‌چین</span>');
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx'])expect(read(p)).toContain('<BrandWordmark');
  expect(css).toContain('letter-spacing: normal');
 });
});
