import React from 'react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CourseRegistrationFlow, moveAlternative } from '../src/components/CourseRegistrationFlow';
import { orderedChosenCourses } from '../src/domain/student-flow-stage';
import type { CourseEligibilityResult } from '../src/types';

const section = {
  offeringId: 'offer-m1', courseId: 'math', courseName: 'ریاضی دو', courseCode: 'M2',
  instructor: 'استاد الف', groupCode: '۰۱', canSelect: true, isEligible: true, overallStatus: 'AVAILABLE', dayOfWeek: 'شنبه',
  startTime: '۱۰:۰۰', endTime: '۱۲:۰۰', units: 3,
} as CourseEligibilityResult;

const props = {
  curriculumId: null, profile: null, evaluations: [section], recommendations: [],
  wishlistCourseIds: ['math'], selectedOfferingIds: [], coursePriorities: [],
  offeringPriorities: {}, onSaveWishlist: async () => true,
  onStage: () => {}, onPrimary: () => {}, onAddFallback: () => {},
  onRemoveFallback: () => {}, onReorderAlternatives: () => {},
  onReorderCourses: () => {},
};

describe('انتخاب درس قبل از استاد و صف ثبت مشترک', () => {
  it('lets the parent journey own progress without hiding contextual actions', () => {
    const courses = renderToStaticMarkup(<CourseRegistrationFlow {...props}
      stage="courses" showStandaloneStages={false} />);
    const teachers = renderToStaticMarkup(<CourseRegistrationFlow {...props}
      stage="preferences" showStandaloneStages={false} />);
    expect(courses).not.toContain('مراحل انتخاب واحد');
    expect(teachers).not.toContain('مراحل انتخاب واحد');
    expect(courses).toContain('مرحله بعد: اولویت استاد');
    expect(teachers).toContain('ویرایش درس‌ها');
  });
  it('does not describe a blocked teacher workspace as saving', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" planBusy />);
    expect(html).not.toContain('در حال ذخیرهٔ تغییرات…');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>/);
  });
  it('still announces an active teacher-plan save and keeps actions locked', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" planSaving />);
    expect(html).toContain('در حال ذخیرهٔ تغییرات…');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>/);
  });
  it('در مرحله اول نام استاد و کنترل گروه را نمایش نمی‌دهد', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="courses"/>);
    expect(html).toContain('۱. انتخاب درس‌ها');
    expect(html).toContain('مرحله بعد: اولویت استاد');
    expect(html).not.toContain('استاد الف');
    expect(html).not.toContain('اولویت ۱');
  });
  it('فقط بعد از ورود به مرحله دوم، اولویت استاد را نمایش می‌دهد', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences"/>);
    expect(html).toContain('استاد الف');
    expect(html).toContain('استاد اول');
    expect(html).toContain('همان اولویت‌ها در صف آمادهٔ ثبت');
  });
  it('اولویت استادها دقیقاً از صف ثبت گرفته می‌شود و کارت‌ها جمع می‌شوند', () => {
    expect(orderedChosenCourses(['math','physics','lab'],['physics','math']))
      .toEqual(['physics','math','lab']);
    const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences"
      coursePriorities={['physics','math']} wishlistCourseIds={['math','physics']}
      selectedOfferingIds={['offer-m1']}/>);
    expect(html.indexOf('course-teachers-physics')).toBeLessThan(html.indexOf('course-teachers-math'));
    expect(html).toContain('۱ از ۲ درس دارای استاد اولِ مجاز');
    expect(html).toContain('aria-expanded="true"');
    expect(readFileSync('src/components/StudentWishlistBuilder.tsx','utf8')).toContain('{!courseFirst && <>');
  });
  it('انتخاب قبلیِ نامجاز را به عنوان استاد اولِ آماده اعلام نمی‌کند', () => {
    const invalid = { ...section, isEligible: false, primaryReason: 'پیش‌نیاز تأیید نشده است' };
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props}
      evaluations={[invalid]} stage="preferences" selectedOfferingIds={['offer-m1']}/>);
    expect(html).toContain('۰ از ۱ درس دارای استاد اولِ مجاز');
    expect(html).toContain('استاد اول قبلی فعلاً مجاز نیست');
    expect(html).not.toContain('استاد اول مشخص است');
  });

  it('جابجایی جایگزین‌ها مرتب‌سازی پایدار و بدون تکرار است', () => {
    expect(moveAlternative(['p2', 'p3', 'p4'], 'p3', -1)).toEqual(['p3', 'p2', 'p4']);
    expect(moveAlternative(['p2', 'p3', 'p3'], 'p3', 1)).toEqual(['p2', 'p3']);
    expect(moveAlternative(['p2'], 'missing', 1)).toEqual(['p2']);
  });
});

describe('first actionable teacher choice', () => {
  const alternate = { ...section, offeringId: 'phys-new', courseId: 'physics',
    courseName: 'Synthetic physics', instructor: 'Synthetic replacement' };
  const old = { ...alternate, offeringId: 'phys-old', canSelect: false,
    isEligible: false, overallStatus: 'NEEDS_REVIEW' } as CourseEligibilityResult;

  it('opens the course whose saved primary needs replacement rather than the already-ready first row', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences"
      wishlistCourseIds={['math', 'physics']} selectedOfferingIds={['offer-m1', 'phys-old']}
      evaluations={[section, old, alternate]} />);
    expect(html.match(/<button[^>]*aria-expanded="true"[^>]*aria-controls="course-teachers-physics"/)).not.toBeNull();
    expect(html).toContain('Synthetic replacement');
    expect(html).toContain('استاد اول قبلی فعلاً مجاز نیست');
  });

  it('opens a usable choice before an earlier course with no groups and preserves their display order', () => {
    const html = renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences"
      wishlistCourseIds={['unoffered', 'physics']} evaluations={[alternate]} />);
    expect(html.indexOf('course-teachers-unoffered')).toBeLessThan(html.indexOf('course-teachers-physics'));
    expect(html.match(/<button[^>]*aria-expanded="true"[^>]*aria-controls="course-teachers-physics"/)).not.toBeNull();
  });
});

 it('renders the exam and a replacement conflict against a retained saved group without changing the existing choices',()=>{
  const other={...section,courseId:'other',offeringId:'other-group',courseName:'درس دیگر',examDate:'1405/10/22 09:00'};
  const candidate={...section,examDate:'1405/10/22 09:00'};
  const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" evaluations={[candidate,other]} selectedOfferingIds={['other-group']}/>);
  expect(html).toContain('آمادگی انتخاب استاد');
  expect(html).toContain('تداخل کلاس با درس دیگر');
  expect(html).toContain('تداخل قطعی امتحان با درس دیگر');
  expect(html).toContain('1405/10/22 09:00');
  expect(html).toContain('بررسی درس بعدی نیازمند استاد');
 });

 it('renders searchable teacher groups and readable selected choice state',()=>{
  const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" selectedOfferingIds={['offer-m1']}/>);
  expect(html).toContain('جست‌وجوی استاد یا شماره گروه');expect(html).toContain('فیلتر گروه‌های استاد');expect(html).toContain('data-choice-state="primary"');expect(html).toContain('اولویت‌های ذخیره‌شده همیشه نمایش داده می‌شوند');
 });

it('retains the saved groups, exposes actual search and never marks unavailable timing as safe',()=>{
 const alternate={...section,offeringId:'alt',instructor:'Synthetic alternate',groupCode:'02',examDate:'1405/10/22'};
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" evaluations={[section,alternate]} selectedOfferingIds={['offer-m1']} offeringPriorities={{math:['offer-m1','alt']}}/>);
 expect(html).toContain('data-teacher-course="math"');expect(html).toContain('data-teacher-offering="alt"');expect(html).toContain('data-choice-state="alternative"');
 expect(html).toContain('type="search"');expect(html).toContain('اطلاعات زمانی یا گروه‌های ذخیره‌شده برای بررسی کامل کافی نیست.');
 expect(html).not.toContain('در داده‌های زمانی فعلی تداخل شناسایی نشد');
});


it('does not infer a primary from two saved groups and labels both for explicit repair',()=>{
  const second={...section,offeringId:'alt',instructor:'Synthetic alternate',groupCode:'02'};
  const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences"
    preferenceView="teachers" evaluations={[section,second]} selectedOfferingIds={['offer-m1','alt']}
    offeringPriorities={{math:['offer-m1','alt']}}/>);
  expect(html).toContain('چند گروه ذخیره شده؛ گروه اول را مشخص کن');
  expect(html).toContain('هیچ‌کدام استاد اول فرض نمی‌شوند');
  expect(html.match(/data-choice-state="saved-ambiguous"/g)).toHaveLength(2);
  expect(html).not.toContain('data-choice-state="primary"');
});


it('discloses missing saved alternatives, retains their rank and offers explicit removal only for an unselected group',()=>{
 const a={...section,offeringId:'alt-a',instructor:'Fixture A'},b={...section,offeringId:'alt-b',instructor:'Fixture B'};
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" preferenceView="teachers"
  evaluations={[section,a,b]} selectedOfferingIds={['offer-m1','missing-selected']}
  offeringPriorities={{math:['offer-m1','alt-a','missing-alternative','alt-b','missing-selected']}}/>);
 expect(html).toContain('اولویت‌های بدون اطلاعات فعلی');
 expect(html).toContain('با جابه‌جایی گروه‌های دیگر حذف نمی‌شوند');
 expect(html).toContain('aria-label="حذف اولویت بدون اطلاعات missing-alternative"');
 expect(html).not.toContain('aria-label="حذف اولویت بدون اطلاعات missing-selected"');
 expect(html).toContain('در برنامه ذخیره شده؛ از برنامه بررسی کن.');
 const second=html.split('data-teacher-offering="alt-b"')[1].split('data-teacher-offering=')[0];
 expect(second).toContain('۴');
});

it('never reports stale teacher readiness or timing assurance while analysis refreshes',()=>{
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" preferenceView="teachers" selectedOfferingIds={['offer-m1']} analysisRefreshing/>);
 expect(html).toContain('آمادگی استاد اول هنوز تأیید نشده است');
 expect(html).toContain('انتخاب‌ها حفظ شده‌اند');
 expect(html).not.toContain('۱ از ۱ درس دارای استاد اولِ مجاز');
 expect(html).not.toContain('در داده‌های زمانی فعلی تداخل شناسایی نشد');
 expect(html).not.toContain('اطلاعات زمانی یا گروه‌های ذخیره‌شده برای بررسی کامل کافی نیست.');
 expect(html).toContain('data-choice-state="primary"');
});
it('excludes conflicting duplicate offering rows without treating either as a confirmed primary',()=>{
 const duplicate={...section,instructor:'Duplicate synthetic name',isEligible:false};
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" preferenceView="teachers" evaluations={[section,duplicate]} selectedOfferingIds={['offer-m1']}/>);
 expect(html).toContain('گزارش گروه‌های تکراری دارد');
 expect(html).toContain('برخی گروه‌های ذخیره‌شده نیز نیازمند بررسی‌اند');
 expect(html).toContain('۰ از ۱ درس دارای استاد اولِ مجاز');
 expect(html).not.toContain('data-teacher-offering="offer-m1"');
 expect(html).not.toContain('data-choice-state="primary"');
});

it('keeps schedule workspace visible and locked while a committed plan is being refreshed',()=>{
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" preferenceView="teachers" selectedOfferingIds={['offer-m1']} analysisRefreshing onApplySuggestedSchedule={async()=>true}/>);
 expect(html).toContain('aria-label="ساخت برنامهٔ پیشنهادی"');
 expect(html).not.toContain('<div hidden=""><section dir="rtl" aria-label="ساخت برنامهٔ پیشنهادی"');
 expect(html).toContain('نتیجهٔ قبلی موقت و قابل اعمال نیست');
 expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*<svg[^>]*>[\s\S]*?پیشنهاد برنامه‌ها<\/button>/);
});

it('keeps schedule workspace accessible but blocks ambiguous report proposals',()=>{
 const html=renderToStaticMarkup(<CourseRegistrationFlow {...props} stage="preferences" preferenceView="teachers" evaluations={[section,{...section,instructor:'Synthetic duplicate'}]} onApplySuggestedSchedule={async()=>true}/>);
 expect(html).toContain('aria-label="ساخت برنامهٔ پیشنهادی"');
 expect(html).not.toContain('<div hidden=""><section dir="rtl" aria-label="ساخت برنامهٔ پیشنهادی"');
 expect(html).toContain('تا دریافت گزارش معتبر، پیشنهاد و تغییر برنامه متوقف است');
 expect(html).not.toContain('اعمال این ترکیب در برنامه من');
});
