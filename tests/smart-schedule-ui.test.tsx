import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CourseRecommendation } from '../src/types';
import { CourseRegistrationFlow } from '../src/components/CourseRegistrationFlow';
import { SmartScheduleBuilder, smartScheduleEmptyMessage } from '../src/components/SmartScheduleBuilder';

describe('student smart scheduler empty-result guidance', () => {
  it('only suggests increasing the attendance cap while there is room to increase it', () => {
    for (const days of [1, 2, 3, 4] as const) {
      expect(smartScheduleEmptyMessage(days, false)).toContain('سقف روز حضور را افزایش بده');
    }
    const atMaximum = smartScheduleEmptyMessage(5, false);
    expect(atMaximum).not.toContain('سقف روز حضور را افزایش بده');
    expect(atMaximum).toContain('گروه‌های جایگزین یا فهرست درس‌ها');
  });

  it('distinguishes a truncated search from an exhausted current search', () => {
    const truncated = smartScheduleEmptyMessage(5, true);
    expect(truncated).toContain('ممکن است گزینه‌های دیگری وجود داشته باشد');
    expect(truncated).not.toContain('سقف روز حضور را افزایش بده');
    expect(smartScheduleEmptyMessage(5, false)).toContain('با گروه‌های موجود و سقف انتخاب‌شده');
  });
});

it('labels the attendance cap for the wishlist rather than the whole saved timetable', () => {
  const html = renderToStaticMarkup(<SmartScheduleBuilder chosenCourseIds={['target']} coursePriorities={[]}
    selectedOfferingIds={['outside']} evaluations={[]} offeringPriorities={{}} busy={false}
    onApply={async () => true} />);
  expect(html).toContain('aria-label="حداکثر روز حضور برای درس‌های فهرست"');
  expect(html).toContain('حداکثر ۱ روز');
  expect(html).toContain('گروه‌های ذخیره‌شدهٔ خارج از فهرست در برنامه می‌مانند');
});


it('keeps named and unknown wishlist courses identifiable even without offering rows', () => {
  const noop = () => {};
  const html = renderToStaticMarkup(<CourseRegistrationFlow stage="preferences" onStage={noop}
    curriculumId="fixture" profile={null} evaluations={[]}
    recommendations={[{ courseId: 'without-offering', courseName: 'ریاضیات گسسته' } as CourseRecommendation]}
    wishlistCourseIds={['without-offering', 'unknown']} selectedOfferingIds={[]} coursePriorities={[]}
    offeringPriorities={{}} onSaveWishlist={async () => false} onPrimary={noop} onAddFallback={noop}
    onRemoveFallback={noop} onReorderAlternatives={noop} onReorderCourses={noop}
    onApplySuggestedSchedule={async () => false} />);
  expect(html).toMatch(/<h3[^>]*>ریاضیات گسسته<\/h3>/);
  expect(html).toMatch(/<h3[^>]*>درس ۲ از فهرست<\/h3>/);
  expect(html).not.toContain('اعمال این ترکیب در برنامه من');
});

it('locks generation and attendance controls even if a caller forgets to mark the parent busy',()=>{
 for(const state of [{analysisRefreshing:true},{reportAmbiguous:true}]){
  const html=renderToStaticMarkup(<SmartScheduleBuilder chosenCourseIds={['target']} coursePriorities={[]} selectedOfferingIds={['outside']} evaluations={[]} offeringPriorities={{}} busy={false} {...state} onApply={async()=>true}/>);
  expect(html).toContain('aria-label="ساخت برنامهٔ پیشنهادی"');
  expect(html.match(/<button[^>]*disabled=""[^>]*>/g)).toHaveLength(6);
  expect(html).toMatch(/<select[^>]*disabled=""/);
  expect(html).toContain('role="status"');
 }
});
