import React from 'react';
import { readFileSync, existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { productIdentity } from '../src/config/product-identity';
import { BrandMark } from '../src/components/BrandMark';
import { BrandWordmark } from '../src/components/BrandWordmark';
import { SiteFooter, COMPANY_NAME_FA, COMPANY_WEBSITE } from '../src/components/SiteFooter';

describe('current approved identity and future rebrand boundary', () => {
  it('keeps existing visible Persian text and direction', () => {
    expect(productIdentity.nameFa).toBe('درس‌چین');
    const markup=renderToStaticMarkup(<BrandWordmark/>);
    expect(markup).toContain('lang="fa" dir="rtl"');
    expect(markup).toContain(productIdentity.nameFa);
  });
  it('keeps the existing local decorative icon available', () => {
    expect(productIdentity.iconPath).toBe('app-icon.svg');
    expect(existsSync('public/'+productIdentity.iconPath)).toBe(true);
    const markup=renderToStaticMarkup(<BrandMark/>);
    expect(markup).toContain(productIdentity.iconPath);
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('alt=""');
  });
  it('keeps document and installed app metadata compatible with display identity', () => {
    const html=readFileSync('index.html','utf8');
    const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));
    expect(html).toContain('name="application-name" content="'+productIdentity.nameFa+'"');
    expect(html).toContain('/'+productIdentity.iconPath);
    expect(manifest.name).toContain(productIdentity.nameFa);
    expect(manifest.short_name).toBe(productIdentity.nameFa);
    expect(manifest.lang).toBe(productIdentity.locale);
    expect(manifest.dir).toBe(productIdentity.direction);
    expect(html).toContain('name="apple-mobile-web-app-title" content="'+productIdentity.nameFa+'"');
    expect(html).toContain('<title>'+productIdentity.nameFa+' - ');
    expect(html).toContain('<html lang="'+productIdentity.locale+'" dir="'+productIdentity.direction+'">');
    expect(manifest.icons.some((icon:{src:string})=>icon.src==='/'+productIdentity.iconPath)).toBe(true);
    // Installed application and saved links must remain stable during discovery.
    expect(manifest.id).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.start_url).toBe('/dashboard?tab=offerings');
  });
});

describe('brand surface integration', () => {
  it('keeps company ownership, accessible footer label and product name aligned', () => {
    const markup=renderToStaticMarkup(<SiteFooter/>);
    expect(markup).toContain('مالکیت و اطلاعات شرکت سازندهٔ '+productIdentity.nameFa);
    expect(markup).toContain('سامانهٔ '+productIdentity.nameFa+' متعلق به شرکت '+COMPANY_NAME_FA);
    expect(markup).toContain('href="'+COMPANY_WEBSITE+'"');
  });
  it('routes display labels through one current identity without introducing brand-dependent routing', () => {
    for(const path of ['src/pages/Landing.tsx','src/components/Navbar.tsx','src/pages/auth/Login.tsx','src/pages/auth/Register.tsx','src/pages/auth/ForgotPassword.tsx','src/App.tsx','src/pages/landing-sections/HeroSection.tsx']){
      const code=readFileSync(path,'utf8');
      expect(code,path).toContain('productIdentity.nameFa');
      expect(code,path).not.toContain('درس‌چین');
      expect(code,path).not.toMatch(/(?:to|path)=\{productIdentity\./);
    }
  });
});
