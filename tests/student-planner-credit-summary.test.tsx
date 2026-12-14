import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SchedulePlanner } from '../src/components/SchedulePlanner';
import type { AcademicLimitInfo, CourseEligibilityResult } from '../src/types';

const row = { offeringId: 'section', courseId: 'course', courseName: 'Synthetic course', courseCode: 'QA',
  units: 3, dayOfWeek: 'شنبه', startTime: '08:00', endTime: '09:00', isEligible: true,
  canSelect: true, overallStatus: 'AVAILABLE',
} as CourseEligibilityResult;
const planner = (academicLimits: AcademicLimitInfo | null) => renderToStaticMarkup(
  <SchedulePlanner academicLimits={academicLimits} currentTerm={{termNumber: 3}}
    profile={{previousTermGpa: 18}} evaluations={[row]} selectedOfferingIds={[row.offeringId]}
    onToggleScheduleOffering={() => {}} onClearSchedule={() => {}} />,
);
const verified = { effectiveMinUnits: 8, effectiveMaxUnits: 19, isSummer: false,
  isGradeA: false, isFinalSemester: true } as AcademicLimitInfo;

describe('student planner only displays confirmed credit limits', () => {
  it('keeps selected units visible but does not infer a ceiling or standing from a raw profile', () => {
    const html = planner(null);
    expect(html.includes('مجموع واحدهای انتخابی')).toBe(true);
    expect(html.includes('محدودیت واحد هنوز از سامانه دریافت نشده است')).toBe(true);
    expect(html.includes('از سقف 8 واحد')).toBe(false);
    expect(html.includes('معدل الف')).toBe(false);
    expect(html.includes('حداکثر سقف:')).toBe(false);
  });

  it('uses the exact effective limits and term from the verified report instead of hardcoded allowances', () => {
    const html = planner(verified);
    expect(html.includes('از سقف 19 واحد')).toBe(true);
    expect(html.includes('16 واحد امکان اخذ')).toBe(true);
    expect(html.includes('(عادی)')).toBe(true);
    expect(html.includes('سقف ۲۴ واحد')).toBe(false);
    expect(html.includes('محدودیت واحد هنوز از سامانه دریافت نشده است')).toBe(false);
  });
});

it('exposes an accessible verified credit meter without creating an inferred limit', () => {
  expect(planner(null)).not.toContain('role="progressbar"');
  const html = planner(verified);
  expect(html).toContain('role="progressbar"');
  expect(html).toContain('aria-valuemax="19"');
  expect(html).toContain('aria-valuenow="3"');
  expect(html).toContain('aria-valuetext="3 واحد از سقف 19 واحد"');
});
