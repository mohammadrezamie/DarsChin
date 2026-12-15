import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {VahedchiLandingHeader} from '../src/brand/VahedchiLandingHeader';
import {VahedchiThemeControl} from '../src/brand/VahedchiThemeControl';
import {VahedchiLandingPlanner} from '../src/brand/VahedchiLandingPlanner';
import {landingEntry} from '../src/brand/landing-entry';
import {getSelectedCourses,DEMO_INITIAL_IDS} from '../src/demo/course-planner';
import type {User} from '../src/types';
import {VahedchiProductLanding} from '../src/pages/VahedchiProductLanding';
import {readFileSync} from 'node:fs';
import {SemesterJourneyBoard} from '../src/brand/SemesterJourneyBoard';
import {studentTools,semesterStages} from '../src/brand/public-student-journey';

describe('VAHEDCHI coherent landing and theme system',()=>{
  it('renders one approved brand header, one visible navigation, closed menu and two native theme choices',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiLandingHeader/></MemoryRouter>);
    expect(html.match(/<header/g)).toHaveLength(1);
    expect(html.match(/<nav/g)).toHaveLength(2);
    expect(html).toMatch(/<dialog\b[^>]*id="vh-public-menu"/);
    expect(html.match(/<dialog\b[^>]*>/)?.[0]).not.toMatch(/\sopen(?:=|\s|>)/);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-public-menu-navigation');
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toContain('role="radiogroup"');expect(html.match(/<input\b[^>]*>/g)?.find(tag=>tag.includes('value="light"'))).toMatch(/\bchecked=""/);
    for(const label of ['روز','شب'])expect(html).toContain('aria-label="'+label+'"');
    expect(html).toContain('vahedchi-icon.svg');expect(html).not.toContain('>VAHEDCHI<');expect(html).toContain('href="/login"');
    expect(html).not.toContain('<select');
  });
  it('preserves the shared native select for the non-landing surfaces',()=>{
    const html=renderToStaticMarkup(<VahedchiThemeControl/>);
    expect(html).toContain('<select');expect(html.match(/<option/g)).toHaveLength(2);
    expect(html).not.toContain('radiogroup');
  });
  it('retains the task journey and public/research boundary in the redesigned composition',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
    expect(html.match(/<h1/g)).toHaveLength(1);expect(html.match(/<header/g)).toHaveLength(1);
    for(const id of ['try-plan','product','education'])expect(html).toContain('id="'+id+'"');
    expect(html).not.toContain('<footer');expect(html).toContain('راهنما');expect(html).not.toContain('vh-step-number');expect(html.match(/<details/g)).toHaveLength(1);expect(html).toContain('vh-sample-editor');
    expect(html).toContain('داده نمونه');expect(html).not.toContain('data-vachi-product-portrait');
    expect(html).not.toContain('pasho-studio-controls');
  });
  it('never displays synthetic values in the operational planner presentation',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiLandingPlanner demo={false} scheduleTarget="/register"/></MemoryRouter>);
    expect(html).toContain('data-planner-presentation="workflow"');expect(html).toContain('href="/register"');expect(html).not.toContain('داده نمونه');expect(html).not.toContain('vh-preview-metrics');
    for(const c of getSelectedCourses(DEMO_INITIAL_IDS))expect(html).not.toContain(c.name);
    expect(html).not.toContain('/demo/');expect(html).not.toContain('data-landing-sample-choice');expect(html).not.toContain('vh-week-strip');
  });
  it('routes verified accounts to the appropriate workspace, never trusts an unresolved identity',()=>{
    const student:User={id:'synthetic',mobile:'09900000000',name:'Synthetic',roles:['student'],createdAt:new Date(0).toISOString()};
    expect(landingEntry(false,student,true).start).toBe('/register');
    expect(landingEntry(false,student,false).student('schedule')).toBe('/dashboard?tab=schedule');
    const staff:User={...student,roles:['admin'],permissions:['admin.panel.access']};
    expect(landingEntry(false,staff,false).start).toBe('/admin');
    expect(landingEntry(false,{...staff,mustChangePassword:true},false).start).toBe('/first-login');
    expect(landingEntry(true,staff,false).start).toBe('/demo/student');
    expect(landingEntry(false,null,false).education).toBe('/login');
  });
  it('connects the same semantic day/night tokens to the header, hero, sample and actor review',()=>{
    const css=readFileSync('src/brand/vahedchi-product.css','utf8');
    for(const key of ['--vh-landing-hero','--vh-landing-panel','--vh-landing-ink','--vh-review-ink:var(--vh-landing-ink)','html.dark .vh-home','input:checked+.vh-theme-face','input:focus-visible+.vh-theme-face','prefers-reduced-motion','forced-colors:active'])expect(css).toContain(key);
    const smoke=readFileSync('scripts/browser-vahedchi-product-smoke.mjs','utf8');
    for(const key of ['page.reload','page.emulateMedia','landing theme: two manual choices'])expect(smoke).toContain(key);
  });
});


it('provides actual sample controls and course-stage and education links without exposing technical controls',()=>{
 const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
 expect(html).toContain('id="vh-main"');expect(html).toContain('aria-labelledby="vh-title"');
 expect(html).not.toContain('رفتن به محتوای اصلی');
 expect(html.match(/data-landing-sample-choice=/g)).toHaveLength(8);
 expect(html.match(/data-sample-selected=/g)).toHaveLength(3);
 expect(html).toContain('data-sample-status="clear"');
 expect(html).toContain('data-sample-conflict-count="0"');
 expect(html).toContain('href="/features"');
 expect(html).toContain('href="/for-universities"');
 expect(html).toContain('تغییرات موقتی‌اند');expect(html).not.toContain('data-vachi-product-portrait');
});
it('does not expose education task links to an unauthorized or unresolved identity',()=>{
 const base:User={id:'synthetic',mobile:'09900000000',name:'Synthetic',roles:['student'],createdAt:new Date(0).toISOString()};
 const full:User={...base,roles:['admin'],permissions:['admin.panel.access']};
 const scoped:User={...base,roles:['admin'],permissions:['demand.manage'],demandScopes:[{campusId:'c',degreeLevelId:'d',majorId:'m'}]};
 for(const actor of [null,base])expect(landingEntry(false,actor,false).educationTask('curricula')).toBeNull();
 expect(landingEntry(false,full,true).educationTask('demand')).toBeNull();
 expect(landingEntry(false,{...full,mustChangePassword:true},false).educationTask('demand')).toBeNull();
 expect(landingEntry(false,full,false).educationTask('offerings')).toBe('/admin?tab=offerings');
 expect(landingEntry(false,scoped,false).educationTask('demand')).toBe('/admin?tab=demand');
 expect(landingEntry(false,scoped,false).educationTask('curricula')).toBeNull();
 expect(landingEntry(false,scoped,false).education).toBe('/admin?tab=demand');
});


it('uses an independent semester-studio composition, ordered product proof and one real planner',()=>{
 const html=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
 expect(html).toContain('data-visual-rebuild="semester-studio"');expect(html).toContain('data-brand-navigation="editorial"');
 expect(html.indexOf('id="vh-intro"')).toBeLessThan(html.indexOf('id="try-plan"'));
 expect(html.indexOf('id="product"')).toBeLessThan(html.indexOf('id="try-plan"'));
 expect(html.match(/data-planner-presentation=/g)).toHaveLength(1);
 expect(html).not.toContain('vh-editorial-grid');expect(html).toContain('vh-term-board');
});


it('renders each selected fixture once in the canonical weekly view',()=>{
 const html=renderToStaticMarkup(<MemoryRouter><VahedchiLandingPlanner demo scheduleTarget="/demo/student?tab=schedule" showWeekGrid/></MemoryRouter>);
 expect(html.match(/data-week-course=/g)).toHaveLength(3);
 expect(html.match(/data-sample-selected=/g)).toHaveLength(3);
 expect(html).not.toContain('vh-preview-list');
 expect(html).toContain('vh-public-week-axis');
 expect(html).toContain('08:00');expect(html).toContain('16:00');
});

it('renders a meaningful operational hero map with the same five real tasks and no duplicate controls or academic values',()=>{
 const html=renderToStaticMarkup(<SemesterJourneyBoard/>);
 expect(html).toContain('data-semester-journey="workflow"');
 expect(html.match(/data-semester-stage=/g)).toHaveLength(3);
 expect(new Set(semesterStages.map(stage=>stage.id)).size).toBe(3);
 expect(new Set(studentTools.map(tool=>tool.tab)).size).toBe(5);
 for(const tool of studentTools)expect(html).toContain(tool.title);
 expect(html).not.toContain('data-planner-presentation');
 expect(html).not.toMatch(/<(a|button|input|canvas)\b/);
});
it('exposes direct student task links only in a demo or with a verified student role',()=>{
 const student:User={id:'synthetic',mobile:'09900000000',name:'Synthetic',roles:['student'],createdAt:new Date(0).toISOString()};
 const staff:User={...student,roles:['admin'],permissions:['admin.panel.access']};
 for(const {tab} of studentTools){
  expect(landingEntry(true,null,false).studentTask(tab)).toBe('/demo/student?tab='+tab);
  expect(landingEntry(false,student,false).studentTask(tab)).toBe('/dashboard?tab='+tab);
  expect(landingEntry(false,student,true).studentTask(tab)).toBeNull();
  expect(landingEntry(false,{...student,mustChangePassword:true},false).studentTask(tab)).toBeNull();
  expect(landingEntry(false,staff,false).studentTask(tab)).toBeNull();
  expect(landingEntry(false,null,false).studentTask(tab)).toBeNull();
 }
});

it('preserves a long account label as the native link and does not duplicate it in the drawer',()=>{
 const html=renderToStaticMarkup(<MemoryRouter><VahedchiLandingHeader account="/first-login" accountLabel="تکمیل ورود"/></MemoryRouter>);
 expect(html.match(/href="\/first-login"/g)).toHaveLength(1);
 expect(html).toContain('تکمیل ورود');
 expect(html).toContain('aria-haspopup="dialog"');
 expect(html).toContain('aria-controls="vh-public-menu"');
 const css=readFileSync('src/brand/vahedchi-product.css','utf8');
 expect(css).toContain('Public header reflow');
 expect(css).toContain('flex-wrap:wrap;align-items:center;justify-content:space-between');
 expect(css).toContain('overflow-wrap:anywhere');
});

it('gives the real planner a full-width editorial section and groups five tasks into the same three stages',()=>{
 const home=renderToStaticMarkup(<MemoryRouter><VahedchiProductLanding/></MemoryRouter>);
 expect(home).toContain('vh-hero-kicker');
 expect(home).toContain('vh-home-section-copy');
 expect(home.match(/class="vh-editorial-index"/g)).toHaveLength(2);
 expect(home).toContain('aria-labelledby="vh-education-title"');
 const page=readFileSync('src/pages/VahedchiPublicPage.tsx','utf8');
 expect(page).toContain('semesterStages.map');
 expect(page).toContain('studentTools.indexOf(tool)+1');
 expect(page).toContain('data-public-task-stage');
 const css=readFileSync('src/brand/public-experience.css','utf8');
 expect(css).toContain('.vh-clean-home .vh-studio{grid-template-columns:minmax(0,1fr)');
 expect(css).toContain('.vh-public-stage-group');
});

it('preserves ordered feature tasks without displaying redundant task numbers',()=>{
 const source=readFileSync('src/pages/VahedchiPublicPage.tsx','utf8');
 expect(source).toContain('start={studentTools.findIndex(tool=>tool.stage===stage.id)+1}');
 expect(source).not.toContain('className="vh-tool-step"');
 const css=readFileSync('src/brand/public-experience.css','utf8');
 expect(css).toContain('.vh-clean-public .vh-public-stage-group .vh-journey-list{grid-template-columns:repeat(2,minmax(0,1fr))');
 expect(css).toContain('li:only-child{grid-column:1/-1}');
});
