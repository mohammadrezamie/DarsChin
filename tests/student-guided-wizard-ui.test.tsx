import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudentJourneyStepper, STUDENT_JOURNEY_STEPS } from '../src/components/StudentJourneyStepper';
import { StudentWishlistBuilder } from '../src/components/StudentWishlistBuilder';
import { studentWorkspaceFromSearch } from '../src/utils/student-workspace-navigation';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const wizard = (step: number, overrides: Record<string, unknown> = {}) => renderToStaticMarkup(
  <StudentJourneyStepper step={step} busy={false} hasProfile={false} hasCurriculum={false}
    academicLimits={null} profile={null} wishlistCount={0}
    onOpenProfile={() => {}} onStep={() => {}} {...overrides} />,
);

describe('guided six-visible-step student workflow (seven persisted IDs)', () => {
  it('begins with a clear step, refuses to confirm a missing curriculum and does not show admin features', () => {
    const html = wizard(0);
    expect(STUDENT_JOURNEY_STEPS).toHaveLength(7);
    expect(html).toContain('پروندهٔ تحصیلی');
    expect(html).toContain('از ۶');
    expect(html).toContain('disabled');
    expect(html).not.toContain('پنل مدیریت');
  });

  it('shows the server-calculated effective unit limit without hardcoded regulatory promises', () => {
    const html = wizard(2, { hasProfile: true, hasCurriculum: true, academicLimits: {
      effectiveMaxUnits: 19, isSummer: false,
    } });
    expect(html).toContain('۱۹ واحد');
    expect(html).toContain('سقف مؤثر');
    expect(html).toContain('تنظیمات و تحلیل سمت سرور');
    expect(html).not.toContain('۲۴ واحد می‌توانی');
  });

  it('does not present an unknown term as normal before the eligibility report', () => {
    const html = wizard(2);
    expect(html.includes('نیمسال: هنوز تأیید نشده')).toBe(true);
    expect(html.includes('نیمسال: عادی')).toBe(false);
  });

  it('allows an interest basket separate from registration, reachable by a student-only URL', () => {
    const html = renderToStaticMarkup(<StudentWishlistBuilder curriculumId={null}
      wishlistCourseIds={[]} evaluations={[]} recommendations={[]} onSave={async () => true}/>);
    expect(studentWorkspaceFromSearch('?tab=wishlist')).toBe('wishlist');
    expect(html).toContain('سبد علاقه‌مندی');
    expect(html).toContain('انتخاب واحد نهایی نیستند');
    expect(html).toContain('۴۰ واحد');
    expect(source('src/components/StudentWishlistBuilder.tsx')).not.toContain('onToggleScheduleOffering');
    expect(source('src/components/StudentDashboard.tsx')).toContain("activeTab === 'wishlist'");
  });

  it('does not overwhelm a first-time account with the whole offerings list', () => {
    const dash = source('src/components/StudentDashboard.tsx');
    expect(dash).toContain("journeyStep === 0 || journeyStep === 2");
    expect(dash).toContain('جدول گروه‌ها و انتخاب نهایی در مراحل بعد');
    expect(dash).toContain("apiRequest<{ step: number }>('/api/student/journey'");
    expect(dash).toContain("apiRequest('/api/student/wishlist'");
    expect(source('src/demo/mock-api.ts')).toContain("path === '/api/student/wishlist/catalog'");
    expect(source('src/demo/mock-api.ts')).toContain("path === '/api/student/journey'");
  });

  it('disables progress during read recovery without saying that a save is pending', () => {
    const html = wizard(3, { blocked: true });
    const tags = html.split('<button').slice(1).map(part => part.split('>')[0]);
    expect(tags).toHaveLength(8);
    expect(tags.every(tag => tag.includes('disabled=""'))).toBe(true);
    expect(html).not.toContain('در حال ذخیره');
  });

  it('maintains a distinct history for previous failures and successes', () => {
    const records = source('src/components/PassedCoursesManager.tsx');
    expect(records).toContain("pc.status !== 'FAILED'");
    expect(records).toContain('مردود · ');
    expect(records).toContain('aria-pressed={isPassed}');
    expect(records).toContain('<button type="button"');
  });
});

describe('visible journey orientation',()=>{
  it('labels exactly six destinations and distinguishes current, previous and upcoming',()=>{
    const html=wizard(4);
    expect(html.match(/data-journey-state="current"/g)).toHaveLength(1);
    expect(html.match(/data-journey-state="previous"/g)).toHaveLength(3);
    expect(html.match(/data-journey-state="upcoming"/g)).toHaveLength(2);
    expect(html).toContain('مرحلهٔ ۴ از ۶');
    expect(html).toContain('min-h-11');
    expect(html).not.toContain('100٪');
  });
  it.each([-1,7,NaN,2.5])('falls back to the first visible stage for malformed progress %s',step=>{
    expect(wizard(step)).toContain('مرحلهٔ ۱ از ۶');
  });
  it('labels the final queue as a stage rather than claiming registration completion',()=>{
    const html=wizard(6);
    expect(html).toContain('مرحلهٔ ۶ از ۶');
    expect(html).not.toContain('۱۰۰٪');
    expect(html).toContain('برنامهٔ نهایی همچنان باید با قوانین و اطلاعات واقعی بررسی شود.');
  });
});

 it('provides a responsive journey grid with one stage count rather than a duplicate badge',()=>{
  const html=wizard(4);expect(html).toContain('dc-journey-grid');expect(html).toContain('dc-journey-tile');expect(html).not.toContain('۴ / ۶');
 });
