import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {BrandMark} from '../src/components/BrandMark';
import {BrandWordmark} from '../src/components/BrandWordmark';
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
  expect(renderToStaticMarkup(React.createElement(BrandMark,{preview:false}))).toContain('app-icon.svg');
  expect(renderToStaticMarkup(React.createElement(BrandMark,{preview:true}))).toContain('vahedchi-icon.svg');
  expect(read('public/vahedchi-icon.svg')).not.toMatch(/<text\b|<image\b|<foreignObject\b/);
  expect(JSON.parse(read('public/manifest.webmanifest')).icons[0].src).toBe('/app-icon.svg');
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx','src/pages/landing-sections/HeroSection.tsx','src/pages/auth/Login.tsx','src/pages/auth/Register.tsx'])expect(read(p)).toContain('<BrandMark');
 });
 it('keeps brand lettering live and the artwork independent of language',()=>{
  const svg=read('public/app-icon.svg');
  expect(svg).not.toMatch(/<text\b|<image\b|<foreignObject\b|[\u0600-\u06ff]/);
  expect(svg).toContain('viewBox="0 0 96 96"');
  expect(svg).toContain('width="96" height="96"');
  const wordmark=read('src/components/BrandWordmark.tsx');
  expect(wordmark).toContain('lang="fa" dir="rtl"');
  expect(renderToStaticMarkup(React.createElement(BrandWordmark,{preview:false}))).toContain('>درس‌چین</span>');
  expect(renderToStaticMarkup(React.createElement(BrandWordmark,{preview:true}))).toContain('>واحدچی</span>');
  for(const p of ['src/components/Navbar.tsx','src/pages/Landing.tsx'])expect(read(p)).toContain('<BrandWordmark');
  expect(css).toContain('letter-spacing: normal');
 });
});
