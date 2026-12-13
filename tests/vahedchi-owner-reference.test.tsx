import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {pashoHeroPose,pashoPose} from '../src/brand/pasho-model';
import {withVachiStage,isFixedVachiStagePart} from '../src/brand/vachi-stage';
import {VahedchiWelcome} from '../src/pages/landing-sections/VahedchiWelcome';
import {quickPlanInitial} from '../src/demo/vahedchi-plan-studio';
import {getSelectedCourses} from '../src/demo/course-planner';
describe('Owner reference landing implementation',()=>{
  it('uses a distinct confident folded-arm hero with neck headphones and grounded feet',()=>{
    const pose=pashoHeroPose('welcome',2,true),part=(name:string)=>pose.find(p=>p.name===name)!;
    expect(part('paw-1').center[0]).toBeGreaterThan(0);
    expect(part('paw1').center[0]).toBeLessThan(0);
    expect(part('headphone1').center[1]).toBeLessThan(.2);
    expect(part('headphone1').center[2]).toBeGreaterThan(.2);
    expect(part('signature-mouth')).toBeDefined();
    expect(part('strap-buckle1')).toBeDefined();
    expect(new Set(pose.map(p=>p.name)).size).toBe(pose.length);
    expect(pose).toEqual(pashoHeroPose('welcome',50,true));
    expect(pashoHeroPose('thinking',2)).toEqual(pashoPose('thinking',2));
    expect(pashoPose('welcome',2).some(p=>p.name==='signature-mouth')).toBe(false);
  });
  it('adds grounded stationary books in the same hero scene, not an image',()=>{
    const p=pashoHeroPose('welcome',2,true),scene=withVachiStage(p,true);
    const books=scene.filter(x=>x.name.startsWith('stage-book-'));
    expect(books).toHaveLength(12);
    expect(books.every(x=>isFixedVachiStagePart(x.name)&&x.mesh==='box')).toBe(true);
    expect(withVachiStage(p,false)).toBe(p);
  });
  it('renders functional routes and honest fixture-derived timetable preview',()=>{
    const html=renderToStaticMarkup(<MemoryRouter><VahedchiWelcome/></MemoryRouter>);
    expect(html).toContain('انتخاب واحد،');expect(html).toContain('هوشمندتر و ساده‌تر');
    expect(html).toContain('مسیرهای اصلی واحدچی');
    for(const href of ['#eligibility','#schedule','#recommendations','#workspaces','#vc-studio'])expect(html).toContain('href="'+href+'"');
    for(const c of getSelectedCourses(quickPlanInitial))expect(html).toContain(c.name);
    expect(html.indexOf('class="vc-character"')).toBeLessThan(html.indexOf('class="vc-hero-week"'));
    expect(html.indexOf('class="vc-hero-week"')).toBeLessThan(html.indexOf('class="vc-feature-rail"'));
    expect(html).toContain('data-occupied="true"');expect(html).toContain('بدون ثبت رسمی دانشگاه');
  });
});
