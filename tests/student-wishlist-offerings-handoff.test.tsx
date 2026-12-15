import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { basketOfferingCoverage, orderedBasketOfferings } from '../src/domain/student-offering-basket';
import { OfferingsList } from '../src/components/OfferingsList';
import { StudentWishlistBuilder } from '../src/components/StudentWishlistBuilder';
import { StudentJourneyStepper } from '../src/components/StudentJourneyStepper';
import type { CourseEligibilityResult } from '../src/types';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const sample = (courseId: string, status: CourseEligibilityResult['overallStatus'] = 'AVAILABLE') => ({
  courseId, offeringId: 'off-' + courseId, courseName: 'درس ' + courseId,
  courseCode: 'TEST-' + courseId, units: 3, category: 'اصلی',
  groupCode: '01', instructor: 'استاد نمونه', dayOfWeek: 'شنبه',
  startTime: '08:00', endTime: '10:00', capacity: 30, enrolledCount: 10,
  overallStatus: status, canSelect: status === 'AVAILABLE',
  isEligible: status === 'AVAILABLE', primaryReason: status === 'AVAILABLE' ? '' : 'پیش‌نیاز احراز نشده',
  allReasons: [], missingPrerequisites: [], missingCorequisites: [],
} as CourseEligibilityResult);

describe('wishlist-to-offerings student handoff', () => {
  it('shows basket subjects in the chosen order without changing eligibility', () => {
    const groups = [sample('physics'),sample('math','BLOCKED_PREREQUISITE'),sample('signals')];
    const result = orderedBasketOfferings(groups,['signals','math','not-offered'],true);
    expect(result.map(x=>x.courseId)).toEqual(['signals','math']);
    expect(result[1].canSelect).toBe(false);
    expect(result[1].overallStatus).toBe('BLOCKED_PREREQUISITE');
    expect(groups.map(x=>x.courseId)).toEqual(['physics','math','signals']);
  });

  it('counts missing course offerings once and allows switching back to the full catalog', () => {
    expect(basketOfferingCoverage(['math','signals','signals','missing'],['math','signals']))
      .toEqual({offered:2,missing:['missing']});
    expect(orderedBasketOfferings([sample('physics'),sample('math')],['math'],false)
      .map(x=>x.courseId)).toEqual(['physics','math']);
  });

  it('renders student-friendly basket availability, teacher groups and an editable back link', () => {
    const html = renderToStaticMarkup(<OfferingsList
      evaluations={[sample('physics'), sample('math'), sample('signals')]}
      selectedOfferingIds={[]}
      onToggleScheduleOffering={()=>{}}
      onOpenProfileModal={()=>{}}
      wishlistCourseIds={['signals','math','missing']}
      initiallyShowWishlist
      onOpenWishlist={()=>{}} />);
    expect(html).toContain('از سبد علاقه‌مندی تا انتخاب گروه واقعی');
    expect(html).toContain('ویرایش سبد علاقه‌مندی');
    expect(html).toContain('نمایش همهٔ درس‌ها');
    expect(html).toContain('گروهی در داده‌های فعلی ندارد');
    expect(html).toContain('استاد نمونه');
    expect(html).not.toContain('درس physics');
  });

  it('does not offer per-group or bulk copy when source codes are missing', () => {
    const valid = {...sample('valid'), rawCourseCode: '410100', groupCode: '01'};
    const incomplete = {...sample('incomplete'), rawCourseCode: undefined};
    const render = (selected: string[]) => renderToStaticMarkup(<OfferingsList
      evaluations={[valid, incomplete]} selectedOfferingIds={selected}
      onToggleScheduleOffering={()=>{}} onOpenProfileModal={()=>{}} />);
    const html = render([valid.offeringId, incomplete.offeringId]);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="کپی کد درس incomplete، گروه 01"/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="کپی کد درس valid، گروه 01"/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="کپی کد گروه‌های انتخاب‌شده"/);
    expect(render([valid.offeringId])).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="کپی کد گروه‌های انتخاب‌شده"/);
    expect(render([valid.offeringId, 'off-stale'])).toMatch(/<button[^>]*disabled=""[^>]*aria-label="کپی کد گروه‌های انتخاب‌شده"/);
    expect(html).toContain('role="status"');
  });

  it('rejects duplicate result rows instead of copying the wrong saved group list', () => {
    const first = {...sample('first'), rawCourseCode: '410100', groupCode: '01'};
    const duplicate = {...first, groupCode: '02'};
    const second = {...sample('second'), rawCourseCode: '410200', groupCode: '03'};
    const render = (rows: CourseEligibilityResult[], selected: string[]) => renderToStaticMarkup(
      <OfferingsList evaluations={rows} selectedOfferingIds={selected}
        onToggleScheduleOffering={() => {}} onOpenProfileModal={() => {}} />,
    );
    const disabled = /<button[^>]*disabled=""[^>]*aria-label="کپی کد گروه‌های انتخاب‌شده"/;
    expect(render([first, duplicate], [first.offeringId, second.offeringId])).toMatch(disabled);
    expect(render([first, duplicate], [first.offeringId])).toMatch(disabled);
    const complete = render([first, second], [second.offeringId, first.offeringId]);
    expect(complete).not.toMatch(disabled);
    expect(complete).not.toContain('آموزشیار');
  });

  it('does not advance from an empty wishlist or empty selected schedule to the queue', () => {
    const props = {
      busy:false,hasProfile:true,hasCurriculum:true,academicLimits:null,profile:null,
      onOpenProfile:()=>{},onStep:()=>{},wishlistCount:0,selectedGroupCount:0,
    };
    const basket=renderToStaticMarkup(<StudentJourneyStepper step={4} {...props} />);
    const group=renderToStaticMarkup(<StudentJourneyStepper step={5} {...props} wishlistCount={3}/>);
    expect(basket).toContain('حداقل یک درس');
    expect(basket).toContain('disabled');
    expect(group).toContain('دست‌کم یک استاد اول مجاز');
    expect(group).toContain('disabled');
    const allowed=renderToStaticMarkup(<StudentJourneyStepper step={5} {...props}
      wishlistCount={3} selectedGroupCount={1}/>);
    expect(allowed).toContain('۱ درس استاد اولِ مجاز دارد');
    expect(allowed).not.toContain('دست‌کم یک استاد اول مجاز');
    // انتخاب درس، استاد و صف ثبت دیگر دانشجو را بین سه فضای نامرتبط جابه‌جا نمی‌کند.
    expect(source('src/components/StudentDashboard.tsx')).toContain("'registration', 'registration', 'registration'");
    expect(source('src/components/StudentDashboard.tsx')).toContain('<CourseRegistrationFlow');
  });

  it('never bypasses eligibility checks from the new basket-only filter', () => {
    const file=source('src/components/OfferingsList.tsx');
    expect(file).toContain('basketOfferingCoverage');
    expect(file).toContain('orderedBasketOfferings');
    expect(file).toContain('onToggleScheduleOffering');
    expect(file).toContain('aria-label="کد برای کپی دستی"');
    expect(file).toContain('value={activeNotice.codes}');
    expect(file).toContain('currentRequest === copyRequest.current');
    expect(source('src/components/StudentDashboard.tsx')).toContain('handleToggleScheduleOffering');
  });
});

describe('student wishlist catalog scope', () => {
  it('does not present saved IDs as outdated before the current chart catalog has loaded', () => {
    const html = renderToStaticMarkup(<StudentWishlistBuilder curriculumId="test-chart"
      wishlistCourseIds={['saved-course']} evaluations={[]} recommendations={[]} onSave={async () => true} />);
    expect(html.includes('در حال دریافت درس‌های چارت')).toBe(true);
    expect(html.includes('پاک‌کردن موارد نامعتبر')).toBe(false);
  });

  it('does not offer cleanup without an active chart', () => {
    const html = renderToStaticMarkup(<StudentWishlistBuilder curriculumId={null}
      wishlistCourseIds={['saved-course']} evaluations={[]} recommendations={[]} onSave={async () => true} />);
    expect(html.includes('ابتدا پرونده و چارت تحصیلی خود را تکمیل کن')).toBe(true);
    expect(html.includes('پاک‌کردن موارد نامعتبر')).toBe(false);
  });
});

it('uses distinct counts and accessible status controls for blocked, passed and review courses', () => {
  const html = renderToStaticMarkup(<OfferingsList evaluations={[
    sample('eligible'), sample('blocked', 'BLOCKED_PREREQUISITE'),
    sample('corequisite', 'BLOCKED_COREQUISITE'), sample('passed', 'ALREADY_PASSED'),
    sample('review', 'NEEDS_REVIEW'), sample('outside-chart', 'NOT_IN_CURRICULUM'),
  ]} selectedOfferingIds={[]} onToggleScheduleOffering={() => {}} onOpenProfileModal={() => {}} />);
  expect(html).toMatch(/aria-pressed="true"[^>]*>همه دروس \(6\)/);
  expect(html).toMatch(/aria-pressed="false"[^>]*>دارای پیش‌نیاز یا هم‌نیاز \(2\)/);
  expect(html).toMatch(/aria-pressed="false"[^>]*>نیازمند بررسی \(2\)/);
  expect(html).toMatch(/aria-pressed="false"[^>]*>قبلاً پاس‌شده \(1\)/);
});

it('exposes labelled catalogue filters and accurately names expanded and selected groups', () => {
  const first = sample('first');
  const second = {...first, offeringId:'second-group', groupCode:'02'};
  const html = renderToStaticMarkup(<OfferingsList evaluations={[first, second]} selectedOfferingIds={[first.offeringId, second.offeringId]}
    onToggleScheduleOffering={()=>{}} onOpenProfileModal={()=>{}} />);
  expect(html).toContain('جست‌وجوی درس و استاد');
  expect(html).toContain('نوع درس');
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain('aria-label="گروه‌های درس first"');
  expect(html.match(/در برنامهٔ انتخاب‌شده/g)).toHaveLength(2);
  expect(html).not.toContain('انتخاب اول (فعال در برنامه)');
  expect(html).toContain('data-offerings-count');
});

it('does not render a numeric credit comparison or discovery counts before the chart loads',()=>{
 const html=renderToStaticMarkup(<StudentWishlistBuilder curriculumId="test-chart" wishlistCourseIds={['saved-course']} evaluations={[]} recommendations={[]} onSave={async()=>true} courseFirst academicMaxUnits={20}/>);
 expect(html).not.toContain('data-candidate-credits');expect(html).not.toContain('data-discovery-count');expect(html).toContain('در حال دریافت درس‌های چارت');
});

it('does not expose a refresh action before a chart catalog is available',()=>{
 const html=renderToStaticMarkup(<StudentWishlistBuilder curriculumId="test-chart" wishlistCourseIds={['saved-course']} evaluations={[]} recommendations={[]} onSave={async()=>true}/>);
 expect(html).not.toContain('به‌روزرسانی فهرست چارت');
 expect(html).not.toContain('data-discovery-empty');
 expect(html).toContain('type="search"');
 const dashboard=source('src/components/StudentDashboard.tsx');
 const flow=source('src/components/CourseRegistrationFlow.tsx');
 for(const component of [dashboard,flow])expect(component).toContain('key={studentCatalogContextKey(profile,curriculumId)}');
});

it('keeps stale analysis out of discovery ranking, credit limit and recommendation copy',()=>{
 const s=source('src/components/StudentWishlistBuilder.tsx');
 expect(s).toContain('analysisRefreshing?emptyEvaluations:evaluations');
 expect(s).toContain('analysisRefreshing?emptyRecommendations:recommendations');
 expect(s).toContain('analysisRefreshing?null:academicMaxUnits');
 expect(s).toContain('effectiveCourseDiscoverySort(sort,analysisRefreshing)');
 expect(s).toContain('!analysisRefreshing&&rec?.reasons?.length');
 expect(s).toContain('onClick={()=>jumpTo(savedHeading.current)}');
 expect(s).toContain('aria-label="سبد ذخیره‌شده"');
 expect(s).toContain('vh-wishlist-course-name');
});

it('gives the native sort control a stable accessible name independent of its option text',()=>{
 expect(source('src/components/StudentWishlistBuilder.tsx')).toContain('name="wishlist-sort" aria-label="ترتیب نمایش درس‌ها"');
});
