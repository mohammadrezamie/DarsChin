import React from 'react';
import {MemoryRouter} from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COMPANY_NAME_FA, COMPANY_WEBSITE, SiteFooter,ProductFooter } from '../src/components/SiteFooter';

describe('canonical company footer', () => {
  it('clearly names the owner, links the canonical corporate site and works in RTL', () => {
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('aria-label="مالکیت و اطلاعات شرکت سازندهٔ درس‌چین"');
    expect(html).toContain('پروژه‌ای از شرکت');
    expect(html).toContain(COMPANY_NAME_FA);
    expect(html).toContain('کلیهٔ حقوق مادی و معنوی سامانهٔ درس‌چین متعلق به شرکت');
    expect(html).toContain(`href="${COMPANY_WEBSITE}"`);
    expect(html).toContain('tnacompany.ir');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('®');
    expect(html).not.toContain('شماره ثبت');
  });

  it('uses a dynamically computed Persian calendar year instead of a hardcoded 2026 notice', () => {
    const currentYear = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' })
      .format(new Date());
    expect(renderToStaticMarkup(<SiteFooter />)).toContain(`© ${currentYear}`);
  });

  it('keeps intentional center alignment on mobile and readable wide-screen balance', () => {
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain('text-center');
    expect(html).toContain('md:flex-row');
    expect(html).toContain('md:text-right');
    expect(html).toContain('min-h-11');
  });
});

describe('Persian alignment and footer integration contract', () => {
  it('retains an RTL default but never overrides all headings and paragraphs to right-align', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    expect(css).toContain('direction: rtl');
    expect(css).toContain('.darschin-page { min-inline-size: 0; text-align: right; }');
    expect(css).not.toMatch(/\.darschin-page\s+:where\(h1,\s*h2,\s*h3,\s*h4,\s*p\)\s*\{\s*text-align:\s*right/);
  });

  it('uses one top-level footer rather than duplicate per-route footers', () => {
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('<SiteFooter withMobileDock=');
    expect(app).toContain("location.pathname === '/dashboard'");
    expect(app).toContain("location.pathname === '/demo/student'");
    for (const path of ['Landing.tsx', 'PlannerDemo.tsx', 'DemoWorkspace.tsx']) {
      const page = readFileSync(new URL(`../src/pages/${path}`, import.meta.url), 'utf8');
      expect(page).not.toContain('<footer');
    }
    const recommendation = readFileSync(
      new URL('../src/pages/landing-sections/RecommendationSection.tsx', import.meta.url), 'utf8'
    );
    expect(recommendation).toContain('text-right');
    expect(recommendation).not.toContain('text-left md:text-right');
    const demo = readFileSync(new URL('../src/pages/DemoWorkspace.tsx', import.meta.url), 'utf8');
    expect(demo).toContain('محدودیت محیط آزمایشی');
  });
});


it('retains one branded footer with real help and account routes, owner attribution and mobile-dock spacing',()=>{
 const html=renderToStaticMarkup(<MemoryRouter initialEntries={['/dashboard']}><ProductFooter withMobileDock/></MemoryRouter>);
 expect(html.match(/<footer/g)).toHaveLength(1);expect(html).toContain('data-product-footer="editorial"');
 expect(html).toContain('data-mobile-dock="true"');expect(html).toContain('vahedchi-icon.svg');
 for(const route of ['/','/help','/login',COMPANY_WEBSITE])expect(html).toContain('href="'+route+'"');
 expect(html).toContain(COMPANY_NAME_FA);expect(html).not.toContain('href="/admin');expect(html).not.toContain('pasho-orbit');
});


it('keeps canonical public navigation without duplicating the account link already in the public header',()=>{
 const html=renderToStaticMarkup(<MemoryRouter initialEntries={['/help']}><ProductFooter/></MemoryRouter>);
 for(const route of ['/','/features','/for-universities','/about','/help',COMPANY_WEBSITE])expect(html).toContain('href="'+route+'"');
 expect(html).not.toContain('href="/login"');expect(html).toContain('vh-public-footer');expect(html).toContain(COMPANY_NAME_FA);
});

it('marks the active public footer destination without duplicate navigation or extra account action',()=>{
 const render=(path:string)=>renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><ProductFooter/></MemoryRouter>);
 for(const path of ['/','/features','/for-universities','/about','/help']){
  const html=render(path);
  const links=html.match(/<a\b[^>]*aria-current="page"[^>]*>/g)??[];
  expect(links).toHaveLength(1);
  expect(links[0]).toContain('href="'+path+'"');
  expect(html).not.toContain('href="/login"');
 }
});
