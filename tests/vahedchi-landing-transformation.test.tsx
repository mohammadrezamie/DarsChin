import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {VahedchiLandingHeader} from '../src/brand/VahedchiLandingHeader';
import {VahedchiThemeControl} from '../src/brand/VahedchiThemeControl';
import {VahedchiProductLanding} from '../src/pages/VahedchiProductLanding';
import {readFileSync} from 'node:fs';

describe('VAHEDCHI coherent landing and theme system',()=>{
  it('renders one approved brand header, one navigation and three native theme choices',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiLandingHeader/></MemoryRouter>);
    expect(html.match(/<nav/g)).toHaveLength(1);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toContain('role="radiogroup"');expect(html.match(/<input\b[^>]*>/g)?.find(tag=>tag.includes('value="system"'))).toMatch(/\bchecked=""/);
    for(const label of ['روز','خودکار','شب'])expect(html).toContain('aria-label="'+label+'"');
    expect(html).toContain('vahedchi-icon.svg');expect(html).toContain('VAHEDCHI');expect(html).toContain('href="/login"');
    expect(html).not.toContain('<select');
  });
  it('preserves the shared native select for the non-landing surfaces',()=>{
    const html=renderToStaticMarkup(<VahedchiThemeControl/>);
    expect(html).toContain('<select');expect(html.match(/<option/g)).toHaveLength(3);
    expect(html).not.toContain('radiogroup');
  });
  it('retains the task journey and public/research boundary in the redesigned composition',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
    expect(html.match(/<h1/g)).toHaveLength(1);expect(html.match(/<header/g)).toHaveLength(1);
    for(const id of ['product','education'])expect(html).toContain('id="'+id+'"');
    expect(html).toContain('vh-landing-footer');expect(html).toContain('vh-step-number');
    expect(html).toContain('داده نمونه');expect(html).not.toContain('data-vachi-product-portrait');
    expect(html).not.toContain('pasho-studio-controls');
  });
  it('connects the same semantic day/night tokens to the header, hero, sample and actor review',()=>{
    const css=readFileSync('src/brand/vahedchi-product.css','utf8');
    for(const key of ['--vh-landing-hero','--vh-landing-panel','--vh-landing-ink','--vh-review-ink:var(--vh-landing-ink)','html.dark .vh-home','input:checked+.vh-theme-face','input:focus-visible+.vh-theme-face','prefers-reduced-motion','forced-colors:active'])expect(css).toContain(key);
    const smoke=readFileSync('scripts/browser-vahedchi-product-smoke.mjs','utf8');
    for(const key of ['page.reload','page.emulateMedia','landing theme: three native choices'])expect(smoke).toContain(key);
  });
});
