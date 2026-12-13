import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {VahedchiProductLanding} from '../src/pages/VahedchiProductLanding';
import {getSelectedCourses,DEMO_INITIAL_IDS} from '../src/demo/course-planner';
import {readFileSync} from 'node:fs';
describe('commercial product redesign boundary',()=>{
  it('renders actual sample data, one hero heading and real task links without research controls',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
    expect(html).toContain('data-product-design="vahedchi"');expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('داده نمونه');for(const c of getSelectedCourses(DEMO_INITIAL_IDS))expect(html).toContain(c.name);
    expect(html).toContain('href="/demo/student?tab=schedule"');expect(html).toContain('href="/demo/admin"');
    expect(html).not.toContain('pasho-orbit');expect(html).not.toContain('pasho-studio-controls');expect(html).not.toContain('نمای بالا');
    expect(html).not.toContain('vc-welcome');
  });
  it('keeps research opt-in out of public build configuration',()=>{
    const src=readFileSync('src/brand/vahedchi-preview.ts','utf8');
    expect(src).toContain("vahedchiLandingPreview&&import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB==='true'");
    for(const file of ['scripts/build-pages-preview.mjs','scripts/build-vercel-brand-preview.mjs'])expect(readFileSync(file,'utf8')).toContain("VITE_VAHEDCHI_RESEARCH_LAB:'false'");
  });
});
