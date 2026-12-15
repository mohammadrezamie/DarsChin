import {describe,it,expect} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {VahedchiQuickPlan} from '../src/pages/landing-sections/VahedchiQuickPlan';
import {getDemoTimeConflicts,getDemoTotalUnits} from '../src/demo/course-planner';
import {readFileSync} from 'node:fs';
describe('VAHEDCHI public-safe preview',()=>{
  it('renders actual synthetic choices and preserves the academic disclaimer',()=>{
    const s=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(VahedchiQuickPlan)));
    expect(s).toContain('ریاضی عمومی ۲');expect(s).toContain('مدارهای الکتریکی ۱');
    expect(s).toContain('۶ واحد');expect(s).toContain('aria-pressed="true"');expect(s).toContain('href="/demo"');expect(s).toContain('فقط تداخل ساعت');
    expect(getDemoTotalUnits(['math2','physics','circuits'])).toBe(9);
    expect(getDemoTimeConflicts(['math2','physics','circuits'])).toHaveLength(1);
  });
  it('keeps build selection restricted to preview and the designated branch',()=>{
    const src=readFileSync('scripts/build-vercel-brand-preview.mjs','utf8');
    expect(src).toContain("env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'design/living-student-brand-lab'");
    expect(src).toContain("VITE_STATIC_PREVIEW:'true'");expect(src).toContain("VITE_VAHEDCHI_LANDING_PREVIEW:'true'");
    expect(src).toContain("execFileSync('npm',['run','build']");
    expect(src).toContain("rmSync('dist/manifest.webmanifest'");
  });
});
