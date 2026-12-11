import React from 'react';
import { readFileSync, existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { productIdentity } from '../src/config/product-identity';
import { BrandMark } from '../src/components/BrandMark';
import { BrandWordmark } from '../src/components/BrandWordmark';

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
  });
});
