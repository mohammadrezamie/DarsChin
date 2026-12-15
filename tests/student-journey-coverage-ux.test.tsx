import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { currentPrimaryCoverage, selectPrimaryGroup } from '../src/domain/student-flow-stage';
import { StudentJourneyStepper } from '../src/components/StudentJourneyStepper';
import { RegistrationLaunchpad } from '../src/components/RegistrationLaunchpad';
import type { CourseEligibilityResult, StudentAcademicProfile } from '../src/types';

const row=(offeringId:string,courseId:string):CourseEligibilityResult=>({
  offeringId,courseId,courseCode:'123',rawCourseCode:'123',courseName:courseId,groupCode:'01',
  instructor:'استاد نمونه',units:3,category:'اصلی',dayOfWeek:'شنبه',startTime:'08:00',
  endTime:'10:00',capacity:30,enrolledCount:2,canSelect:true,isEligible:true,
  overallStatus:'AVAILABLE',primaryReason:'',allReasons:[],missingPrerequisites:[],missingCorequisites:[],
});
const a=row('a','math'),b=row('b','physics');
const profile={userId:'student',majorId:'ee',entryYearId:'1403',currentTermId:'term'} as StudentAcademicProfile;

describe('دقیق‌بودن راهنمای استاد اول و صف مشترک',()=>{
  it('گروه کهنه یا غیرمجاز، آمادگی برای ثبت نیست',()=>{
    expect(currentPrimaryCoverage(['math'],['b'],[a,b])).toEqual({total:1,ready:0,pending:1});
    expect(currentPrimaryCoverage(['math'],['a'],[{...a,isEligible:false}]).ready).toBe(0);
    expect(currentPrimaryCoverage(['math'],['a'],[{...a,canSelect:false}]).ready).toBe(0);
    expect(currentPrimaryCoverage(['math'],['a'],[{...a,overallStatus:'BLOCKED_PREREQUISITE'}]).ready).toBe(0);
    expect(currentPrimaryCoverage(['math','physics','math'],['a'],[a,b])).toEqual({total:2,ready:1,pending:1});
  });
  it('قدم مرور صف بدون استاد فعلی باز نیست',()=>{
    const base={step:5,busy:false,hasProfile:true,hasCurriculum:true,academicLimits:null,
      profile,wishlistCount:1,onOpenProfile:()=>{},onStep:()=>{}};
    const no=renderToStaticMarkup(<StudentJourneyStepper {...base} selectedGroupCount={0}/>);
    const yes=renderToStaticMarkup(<StudentJourneyStepper {...base} selectedGroupCount={1}/>);
    expect(no).toContain('گروه‌های قدیمی حساب نمی‌شوند');
    expect(no).toContain('disabled=""');
    expect(yes).toContain('۱ درس استاد اولِ مجاز دارد');
    expect(yes).not.toContain('گروه‌های قدیمی حساب نمی‌شوند');
  });
  it('هنگام ذخیره، کپی و علامت زدن و چینش غیرفعال می‌شوند',()=>{
    const html=renderToStaticMarkup(<RegistrationLaunchpad evaluations={[a]}
      selectedOfferingIds={['a']} coursePriorities={['math']} profile={profile}
      curriculumId="chart" planBusy={true} onEditPriorities={()=>{}}
      onReorderCourses={()=>{}}/>);
    // Match independent of React's attribute serialization order.
    for (const [key, value] of [
      ['aria-label','کپی کد درس بعدی'],
      ['aria-label','کپی کد math'],
      ['aria-label','علامت ثبت math گروه 01'],
      ['aria-controls','registration-queue-list'],
    ]) {
      const tag=html.split('<button').find(chunk => chunk.split('>')[0].includes(key+'="'+value+'"'));
      expect(tag).toBeDefined();
      expect(tag?.split('>')[0]).toContain('disabled=""');
    }
  });
});

it('merges legacy recommendation progress into the single course-selection step',()=>{
 const html=renderToStaticMarkup(<StudentJourneyStepper step={3} busy={false} hasProfile hasCurriculum academicLimits={null} profile={profile} wishlistCount={1} onOpenProfile={()=>{}} onStep={()=>{}}/>);
 expect(html).toContain('مرحلهٔ ۴ از ۶');expect(html).toContain('درس‌های مجاز و پیشنهادهای هوشمند را همین‌جا بررسی و انتخاب کن');expect(html).not.toContain('پیشنهادهای مهم');
});


it('repairs only the requested course and preserves every displaced group as an ordered fallback',()=>{
  const second={...a,offeringId:'a-second',groupCode:'02'};
  const third={...a,offeringId:'a-third',groupCode:'03'};
  const selected=['a','b','a-second','unknown-saved'];
  expect(selectPrimaryGroup('math','a-second',selected,[second,b,third,a],['a-third','a'])).toEqual({
    selectedOfferingIds:['b','unknown-saved','a-second'],
    offeringPriority:['a-second','a','a-third'],
  });
  expect(selectPrimaryGroup('math','b',selected,[second,b,third,a],[])).toBeNull();
  expect(selectPrimaryGroup('math','a-second',selected,[second,second,b,a],[])).toBeNull();
  expect(selected).toEqual(['a','b','a-second','unknown-saved']);
});

it('does not count a duplicate selected ID as a second saved group',()=>{
  expect(currentPrimaryCoverage(['math','physics'],['a','a','b'],[a,b])).toEqual({total:2,ready:2,pending:0});
});

it('offers a clear explicit repair action for an ambiguous saved course in the manual queue',()=>{
  const second={...a,offeringId:'a-second',groupCode:'02'};
  const html=renderToStaticMarkup(<RegistrationLaunchpad evaluations={[a,second,b]}
    selectedOfferingIds={['a','b','a-second']} coursePriorities={['math','physics']}
    offeringPriorities={{math:['a','a-second'],physics:['b']}} chosenCourseIds={['math','physics']}
    profile={profile} curriculumId="chart" onEditPriorities={()=>{}} onResolvePrimary={()=>{}}
    onReorderCourses={()=>{}}/>);
  expect(html).toContain('چند گروه برای این درس ذخیره شده است');
  expect(html).toContain('مشخص‌کردن گروه اول');
  expect(html).toContain('data-ambiguous-primary');
});

it('renders six labelled product milestones with explicit state, legacy alias and write blocking',()=>{
 const base={step:3,busy:false,hasProfile:true,hasCurriculum:true,academicLimits:null,profile,wishlistCount:1,onOpenProfile:()=>{},onStep:()=>{}};
 const html=renderToStaticMarkup(<StudentJourneyStepper {...base} productPresentation/>);
 expect(html).toContain('data-product-journey="true"');
 expect(html.match(/data-journey-state="complete"/g)).toHaveLength(3);
 expect(html.match(/data-journey-state="current"/g)).toHaveLength(1);
 expect(html.match(/data-journey-state="upcoming"/g)).toHaveLength(2);
 expect(html).toContain('مرحلهٔ ۴: انتخاب درس‌ها');
 for(const chunk of html.split('<button').filter(s=>s.split('>')[0].includes('data-journey-state="upcoming"')))expect(chunk.split('>')[0]).toContain('disabled=""');
 const blocked=renderToStaticMarkup(<StudentJourneyStepper {...base} productPresentation blocked/>);
 for(const chunk of blocked.split('<button').filter(s=>s.split('>')[0].includes('data-journey-state=')))expect(chunk.split('>')[0]).toContain('disabled=""');
 expect(renderToStaticMarkup(<StudentJourneyStepper {...base}/>)).not.toContain('data-journey-state');
});
