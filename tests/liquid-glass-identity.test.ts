import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {BrandMark} from '../src/components/BrandMark';
import {BrandWordmark} from '../src/components/BrandWordmark';
import {productIdentity} from '../src/config/product-identity';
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
  const mark=renderToStaticMarkup(React.createElement(BrandMark));
  expect(mark).toContain('src="'+import.meta.env.BASE_URL+productIdentity.iconPath+'"');
  expect(mark).toContain('aria-hidden="true"');
  expect(mark).toContain('alt=""');
  const manifest=JSON.parse(read('public/manifest.webmanifest'));
  expect(manifest.icons.some((icon: {src:string})=>icon.src==='/'+productIdentity.iconPath)).toBe(true);
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx','src/pages/landing-sections/HeroSection.tsx','src/pages/auth/Login.tsx','src/pages/auth/Register.tsx'])expect(read(p)).toContain('<BrandMark');
 });
 it('keeps brand lettering live and the artwork independent of language',()=>{
  const svg=read('public/app-icon.svg');
  expect(svg).not.toMatch(/<text\b|<image\b|<foreignObject\b|[\u0600-\u06ff]/);
  expect(svg).toContain('viewBox="0 0 96 96"');
  expect(svg).toContain('width="96" height="96"');
  const wordmark=renderToStaticMarkup(React.createElement(BrandWordmark));
  expect(wordmark).toContain('lang="fa" dir="rtl"');
  expect(wordmark).toContain('>'+productIdentity.nameFa+'</span>');
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx'])expect(read(p)).toContain('<BrandWordmark');
  expect(css).toContain('letter-spacing: normal');
 });
});
