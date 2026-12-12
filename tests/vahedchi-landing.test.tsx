import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {isVahedchiLandingPreview} from '../src/brand/vahedchi-preview';
import {VahedchiWelcome} from '../src/pages/landing-sections/VahedchiWelcome';
import {buildMesh,pashoPose} from '../src/brand/pasho-model';
describe('VAHEDCHI integrated landing',()=>{
  it('requires both explicit flags',()=>{
    expect(isVahedchiLandingPreview('true','true')).toBe(true);
    for(const value of [undefined,false,'false',true]){expect(isVahedchiLandingPreview(value,'true')).toBe(false);expect(isVahedchiLandingPreview('true',value)).toBe(false);}
  });
  it('renders actual accessible links and synthetic disclosure',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiWelcome/></MemoryRouter>);
    expect(html).toContain('واحدچی');expect(html).toContain('VAHEDCHI');expect(html).toContain('بدون ثبت رسمی دانشگاه');
    expect(html).toContain('href="#schedule"');expect(html).toContain('href="#hero"');expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('واچی');expect(html).toContain('پنهان کردن شخصیت');expect(html).toContain('توقف حرکت');
  });
  it('keeps bounded low detail meshes and brand accessories',()=>{
    expect(buildMesh('sphere','low').length).toBeLessThan(buildMesh('sphere').length);
    expect(buildMesh('cone','low').length).toBeLessThan(buildMesh('cone').length);
    const parts=pashoPose('welcome',2);
    for(const name of ['forelock0','hoodie-badge','cargo-pocket1','shoe-panel1','backpack-zip'])expect(parts.some(part=>part.name===name)).toBe(true);
    expect(parts.every(part=>part.center.every(Number.isFinite)&&part.scale.every(v=>v>0))).toBe(true);
  });
});
