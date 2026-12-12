import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { initialRegistrationStage } from '../src/domain/student-flow-stage';
import { StudentWishlistBuilder } from '../src/components/StudentWishlistBuilder';

const src = (name: string) => readFileSync(name, 'utf8');

describe('موقت‌بودن دمو و بازیابی تجربهٔ دانشجو', () => {
  it('بدون درس منتخب استاد را نشان نمی‌دهد', () => {
    expect(initialRegistrationStage(0, 2)).toBe('courses');
    expect(initialRegistrationStage(5, 0)).toBe('courses');
    expect(initialRegistrationStage(5, 2)).toBe('preferences');
    expect(initialRegistrationStage(6, 1)).toBe('preferences');
  });
  it('اولین گام از دانشجو فقط نام درس را می‌خواهد', () => {
    const html = renderToStaticMarkup(<StudentWishlistBuilder curriculumId={null}
      wishlistCourseIds={[]} evaluations={[]} recommendations={[]}
      onSave={async () => true} courseFirst />);
    expect(html).toContain('انتخاب درس و پیشنهاد هوشمند');
    expect(html).toContain('درس‌ها را یک بار انتخاب کن');
    expect(html).not.toContain('حتی ۴۰ واحد');
  });
  it('بازکردن مجدد پنل مرحله را بازیابی می‌کند و ذخیرهٔ استاد آن را ناخواسته بازنشانی نمی‌کند', () => {
    const dashboard = src('src/components/StudentDashboard.tsx');
    expect(dashboard).toContain('registrationStageOwnerRef.current !== stageContext || confirmedStep !== journeyStep');
    expect(dashboard).toContain('initialRegistrationStage(confirmedStep, chosenIds.length)');
    expect(dashboard).toContain('registrationStageOwnerRef.current = null');
  });
  it('قابلیت بستن دمو از انتشار نهایی موجود است اما نسخهٔ Pages همچنان آزمایشی می‌ماند', () => {
    expect(src('src/config/demo-availability.ts')).toContain("VITE_PUBLIC_DEMO !== 'false'");
    expect(src('src/config/demo-availability.ts')).toContain("VITE_STATIC_PREVIEW === 'true'");
    expect(src('src/App.tsx')).toContain('{publicDemoEnabled && <>');
    const landing=src('src/pages/Landing.tsx');
    expect(landing).toContain('{publicDemoEnabled && !vahedchiLandingPreview && <section');
    expect(landing).toContain('{vahedchiLandingPreview&&<VahedchiWelcome/>}');
    expect(src('src/pages/landing-sections/VahedchiWelcome.tsx')).toContain("publicDemoEnabled?'/demo/student':'/register'");
  });
  it('uses the owner-approved neutral reading canvas and colorful glass accents', () => {
    const css = src('src/index.css');
    const hero = src('src/pages/landing-sections/HeroSection.tsx');
    expect(css).toContain('--dc-canvas: #f5f7fa');
    expect(css).not.toContain('--dc-canvas: #fff9fc');
    expect(hero).toContain('dc-brand-text');
    expect(hero).not.toContain('from-teal-700 via-emerald-700 to-amber-700');
    expect(css).toContain('--dc-violet-soft');
    expect(css).toContain('--dc-aqua-soft');
  });
});
