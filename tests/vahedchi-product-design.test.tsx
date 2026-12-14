import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {VahedchiPublicPage} from '../src/pages/VahedchiPublicPage';
import {publicProductPages} from '../src/brand/public-product-pages';
import {VahedchiProductLanding} from '../src/pages/VahedchiProductLanding';
import {getSelectedCourses,DEMO_INITIAL_IDS} from '../src/demo/course-planner';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {getBrandIdentity} from '../src/brand/brand-identity';
import {vahedchiProductCanvas} from '../src/brand/theme-palette-values.mjs';
import {companionName} from '../src/brand/companion-name';
import {VahedchiProductStudentHeader} from '../src/brand/VahedchiProductStudentHeader';
describe('commercial product redesign boundary',()=>{
  it('renders actual sample data, one hero heading and real task links without research controls',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
    expect(html).toContain('data-product-design="vahedchi"');expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('داده نمونه');for(const c of getSelectedCourses(DEMO_INITIAL_IDS))expect(html).toContain(c.name);
    expect(html).toContain('href="/demo/student?tab=schedule"');expect(html).toContain('href="/for-universities"');
    expect(html).not.toContain('pasho-orbit');expect(html).not.toContain('pasho-studio-controls');expect(html).not.toContain('نمای بالا');
    expect(html).not.toContain('vc-welcome');expect(html).not.toContain('data-vachi-product-portrait');
  });
  it('keeps research opt-in out of public build configuration',()=>{
    const src=readFileSync('src/brand/vahedchi-preview.ts','utf8');
    expect(src).toContain("vahedchiLandingPreview&&import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB==='true'");
    for(const file of ['scripts/build-pages-preview.mjs','scripts/build-vercel-brand-preview.mjs'])expect(readFileSync(file,'utf8')).toContain("VITE_VAHEDCHI_RESEARCH_LAB:'false'");
  });
});

describe('owner-approved identity and learning resources',()=>{
  it('preserves the approved calendar mark and companion names',()=>{
    const bytes=readFileSync('public/vahedchi-icon.svg');
    const gitBlob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    expect(gitBlob).toBe('c6bea903427301feb456522339b3c73b4d87c014');
    expect(getBrandIdentity(true,true)).toMatchObject({name:'واحدچی',latin:'VAHEDCHI',icon:'vahedchi-icon.svg'});
    expect(companionName).toEqual({fa:'واچی',en:'VACHI'});
  });
  it('keeps archive and customer canvas contracts distinct and aligned',()=>{
    const css=readFileSync('src/brand/vahedchi-product.css','utf8');
    expect(getBrandIdentity(true)).toMatchObject({light:'#f2fafb',dark:'#081426'});
    for(const mode of ['light','dark'] as const)expect(css).toContain('--vh-canvas:'+getBrandIdentity(true,true)[mode]);
    expect(getBrandIdentity(false)).toMatchObject({light:'#f5f7fa',dark:'#171c24'});
    expect(getBrandIdentity(true,true)).toMatchObject({light:'#f3f8fa',dark:'#101b2c'});
    for(const accent of [vahedchiProductCanvas.accent,vahedchiProductCanvas.darkAccent])expect(css).toContain('--vh-accent:'+accent);

    const luminance=(h:string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const ratio=(a:string,b:string)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    for(const mode of ['light','dark'] as const){
      const selector=mode==='light'?'html[data-design-system=vahedchi]{':'html.dark[data-design-system=vahedchi]{';
      const block=css.split(selector)[1].split('}')[0];const token=(name:string)=>new RegExp('--vh-'+name+':(#[0-9a-f]{6})(?:;|})','i').exec(block+'}')?.[1]??(name==='paper'||name==='on-accent'?'#ffffff':'');
      for(const bg of ['canvas','paper','accent-soft'])for(const fg of ['ink','muted','accent'])expect(ratio(token(bg),token(fg)),mode+' '+bg+' '+fg).toBeGreaterThanOrEqual(4.5);
      expect(ratio(token('accent'),token('on-accent'))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps the approved study pack locally available with provenance',()=>{
    for(const p of [".agents/skills/frontend-design/SKILL.md",".agents/skills/frontend-design/LICENSE.txt",".agents/skills/vahedchi-web-interface-audit/SKILL.md",".agents/skills/vahedchi-web-interface-audit/LICENSE",".agents/skills/vahedchi-modern-web/SKILL.md",".agents/skills/vahedchi-modern-web/LICENSE.md","docs/design/LEARNING_SOURCES.md",".agents/skills/vahedchi-modern-web/references/css/design-token-reactivity.md",".agents/skills/vahedchi-modern-web/references/css/responsive-design.md",".agents/skills/vahedchi-modern-web/references/css/css-layout.md",".agents/skills/vahedchi-modern-web/references/css/size-aware-styling.md",".agents/skills/vahedchi-modern-web/references/css/fluid-scaling.md",".agents/skills/vahedchi-modern-web/references/visual-design/typography.md",".agents/skills/vahedchi-modern-web/references/visual-design/dark-mode.md",".agents/skills/vahedchi-modern-web/references/visual-design/contrast-color.md",".agents/skills/vahedchi-modern-web/references/accessibility/respect-os-text-scale.md",".agents/skills/vahedchi-modern-web/references/accessibility/accessible-error-announcement.md",".agents/skills/vahedchi-modern-web/references/ui-components/dialog.md",".agents/skills/vahedchi-modern-web/references/performance/defer-rendering-heavy-content.md",".agents/skills/vahedchi-modern-web/references/performance/faster-spa-view-transitions.md"])expect(existsSync(p),p).toBe(true);
  });
});

it('keeps task actions and verified metrics in a compact disclosure without inventing values',()=>{
  const html=renderToStaticMarkup(<VahedchiProductStudentHeader name="Synthetic" demo ready={false} selected={2} conflicts={1} limits={null} onProfile={()=>{}} onImport={()=>{}} compact/>);
  expect(html).toContain('data-header-density="compact"');
  expect(html).toContain('data-student-summary');
  expect(html).toContain('خلاصهٔ برنامه و پیشرفت تحصیلی');
  expect(html).toContain('پروندهٔ تحصیلی');expect(html).toContain('دریافت دروس');
  expect(html).toContain('مصوبه یا مجوز رسمی دانشگاه نیستند');
  expect(html).not.toContain('برنامه ترمت را در یک مسیر منظم مدیریت کن');
});


describe('public product information architecture',()=>{
  it('renders three distinct public information destinations with one heading and a native menu',()=>{
    expect(new Set(publicProductPages.map(p=>p.path)).size).toBe(3);
    for(const p of publicProductPages){
      const html=renderToStaticMarkup(<MemoryRouter initialEntries={[p.path]}><VahedchiPublicPage/></MemoryRouter>);
      expect(html).toContain('data-public-product-page="'+p.path+'"');
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain('<dialog');expect(html).toContain('aria-controls="vh-public-menu"');
      expect(html).not.toContain('pasho-studio-controls');
    }
  });
  it('labels examples as fictional and the company attribution as a public source',()=>{
    const render=(path:string)=>renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><VahedchiPublicPage/></MemoryRouter>);
    const home=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
    expect(home).toContain('مثال آموزشی فرضی');
    expect(home).toContain('data-planner-presentation="synthetic"');
    expect(render('/features')).not.toContain('data-public-tour=');
    expect(render('/features')).toContain('صف ثبت در معیار');
    expect(render('/about')).toContain('https://tnacompany.ir/');
    expect(render('/about')).toContain('تکین‌پرو');
  });
});
