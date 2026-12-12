import { describe,expect,it } from 'vitest';
import { savedScheduleReview, suggestSmartSchedules } from '../src/domain/smart-schedule';
import type { CourseEligibilityResult } from '../src/types';

const mk=(id:string,courseId:string,day='شنبه',start='08:00',end='10:00',examDate?:string):CourseEligibilityResult=>({
  offeringId:id,courseId,courseCode:courseId,courseName:courseId,
  instructor:'استاد '+id,groupCode:id,dayOfWeek:day,startTime:start,endTime:end,
  canSelect:true,isEligible:true,overallStatus:'AVAILABLE',examDate,
} as CourseEligibilityResult);
const m1=mk('math-a','math','شنبه','08:00','10:00');
const m2=mk('math-b','math','دوشنبه','08:00','10:00');
const p1=mk('physics-a','physics','شنبه','10:00','12:00');
const p2=mk('physics-b','physics','سه‌شنبه','08:00','10:00');
const base={
  chosenCourseIds:['math','physics'],coursePriorities:['math','physics'],
  evaluations:[m1,m2,p1,p2],offeringPriorities:{math:['math-b','math-a'],physics:['physics-b','physics-a']},
  maxDays:2 as const,criterion:'fewest-days' as const,
};
describe('موتور ساخت برنامهٔ واقعی ۲ تا ۵ روزه',()=>{
  it('یک گروه برای هر درس و ترکیب کم‌روز بدون تداخل پیشنهاد می‌دهد',()=>{
    const result=suggestSmartSchedules(base);
    expect(result.options.length).toBeGreaterThan(0);
    expect(result.options[0].days).toEqual(['شنبه']);
    expect(result.options[0].offeringIds).toEqual(['math-a','physics-a']);
    expect(result.options[0].offerings.map(o=>o.courseId)).toEqual(['math','physics']);
    expect(result.options.every(s=>s.days.length<=2)).toBe(true);
  });
  it('honors a strict one-day cap even when preferred instructors require a second day', () => {
    const fit = suggestSmartSchedules({ ...base, maxDays: 1, criterion: 'my-teachers' });
    expect(fit.options.map(option => option.offeringIds)).toEqual([['math-a', 'physics-a']]);
    expect(fit.options[0]?.days).toEqual(['شنبه']);
    const noFit = suggestSmartSchedules({ ...base, maxDays: 1, evaluations: [m1, p2] });
    expect(noFit.options).toEqual([]);
    expect(noFit.approximate).toBe(false);
  });
  it('ranks imported Arabic weekday variants as the same canonical day without inventing a conflict', () => {
    const result = suggestSmartSchedules({
      ...base, evaluations: [
        mk('math-arabic', 'math', 'يك شنبه', '08:00', '09:00'),
        mk('physics-native', 'physics', 'یکشنبه', '09:00', '11:00'),
      ],
    });
    expect(result.unverifiedTimeCourseIds).toEqual([]);
    expect(result.options[0]?.days).toEqual(['یکشنبه']);
    expect(result.options[0]?.offeringIds).toEqual(['math-arabic', 'physics-native']);
  });
  it('اولویت استاد تعیین‌شده توسط دانشجو را در صورت مجاز بودن ترجیح می‌دهد',()=>{
    const result=suggestSmartSchedules({...base,maxDays:3,criterion:'my-teachers'});
    expect(result.options[0].offeringIds).toEqual(['math-b','physics-b']);
    expect(result.options[0].days).toHaveLength(2);
  });
  it('در حالت کمترین روز، فاصلهٔ طولانی و ترجیح استاد برنامهٔ یک‌روزه را عقب نمی‌اندازد',()=>{
    const result=suggestSmartSchedules({...base,evaluations:[
      mk('a-early','math','شنبه','00:00','00:10'),
      mk('b-late','physics','شنبه','23:45','23:59'),
      ...[1,2,3].map(n=>mk('a-pref-'+n,'math','دوشنبه')),
      ...[1,2,3].map(n=>mk('b-pref-'+n,'physics','چهارشنبه')),
    ],offeringPriorities:{math:['a-pref-1','a-pref-2','a-pref-3'],physics:['b-pref-1','b-pref-2','b-pref-3']}});
    expect(result.options[0].offeringIds).toEqual(['a-early','b-late']);
    expect(result.options[0].days).toEqual(['شنبه']);
    expect(result.options[1].days).toHaveLength(2);
  });
  it('برای تعداد روز برابر، فاصلهٔ کمتر حتی بدون استاد ترجیحی جلوتر است',()=>{
    const result=suggestSmartSchedules({...base,evaluations:[
      m1,
      mk('p-near','physics','شنبه','10:15','12:00'),
      mk('p-preferred','physics','شنبه','10:30','12:00'),
    ],offeringPriorities:{physics:['p-preferred']}});
    expect(result.options.map(option=>option.gapsMinutes)).toEqual([15,30]);
  });
  it('از تداخل زمان کلاس و شروع مشترک امتحان پیشنهاد نمی‌سازد',()=>{
    const collision=suggestSmartSchedules({...base,evaluations:[
      mk('math-a','math','شنبه','08:00','10:00','1405/11/10 - 08:00'),
      mk('physics-a','physics','شنبه','09:00','11:00','1405/11/10 - 08:00'),
    ]});
    expect(collision.options).toEqual([]);
  });
  it('discards an exam overlap across calendars while retaining a back-to-back alternative', () => {
    const result = suggestSmartSchedules({...base, evaluations:[
      mk('math-a','math','شنبه','08:00','10:00','۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰'),
      mk('physics-overlap','physics','یکشنبه','09:00','11:00','2026-04-10 10:00 - 12:00'),
      mk('physics-adjacent','physics','یکشنبه','09:00','11:00','2026-04-10T10:30'),
    ]});
    expect(result.options.map(option => option.offeringIds)).toEqual([['math-a','physics-adjacent']]);
  });
  it('updates gaps when classes are inserted before, after or between existing classes', () => {
    const rows = [
      mk('a', 'a', 'شنبه', '09:00', '10:00'),
      mk('b', 'b', 'شنبه', '12:00', '13:00'),
      mk('c', 'c', 'شنبه', '10:15', '11:45'),
      mk('d', 'd', 'شنبه', '08:00', '08:50'),
      mk('e', 'e', 'شنبه', '13:10', '14:00'),
      mk('f', 'f', 'دوشنبه', '07:00', '08:00'),
    ];
    const chosen = rows.map(row => row.courseId);
    for (const coursePriorities of [chosen, [...chosen].reverse(), ['c', 'd', 'f', 'b', 'e', 'a']]) {
      const result = suggestSmartSchedules({
        ...base, chosenCourseIds: chosen, coursePriorities, evaluations: rows, offeringPriorities: {},
      });
      expect(result.options).toHaveLength(1);
      expect(result.options[0]?.days).toEqual(['شنبه', 'دوشنبه']);
      expect(result.options[0]?.gapsMinutes).toBe(50);
    }
  });

  it('offers only groups compatible with saved classes outside the wishlist', () => {
    const saved = mk('kept', 'project', 'شنبه', '09:00', '10:00', '۱۴۰۵/۱۱/۱۰ - ۰۸:۰۰');
    const replaced = mk('previous-math', 'math', 'دوشنبه', '10:00', '12:00');
    const badClass = mk('class-clash', 'math', 'شنبه', '08:30', '09:30');
    const badExam = mk('exam-clash', 'math', 'یکشنبه', '08:00', '09:30', '1405-11-10T08:00:00');
    const safe = mk('safe', 'math', 'دوشنبه', '10:00', '12:00', '1405-11-10T08:01:00');
    const result = suggestSmartSchedules({
      ...base, chosenCourseIds: ['math'], coursePriorities: [], offeringPriorities: {},
      evaluations: [saved, replaced, badClass, badExam, safe],
      selectedOfferingIds: ['kept', 'previous-math'],
    });
    expect(result.options.map(option => option.offeringIds)).toEqual([['previous-math'], ['safe']]);
    expect(result.missingCourseIds).toEqual([]);
    expect(result.unverifiedTimeCourseIds).toEqual([]);
  });

  it('does not offer an unsavable plan when two retained groups already conflict', () => {
    const savedA = mk('kept-a', 'project', 'دوشنبه', '09:00', '11:00', '۱۴۰۵/۱۱/۱۰ - ۰۸:۰۰');
    const savedB = mk('kept-b', 'seminar', 'دوشنبه', '10:00', '12:00', '1405-11-10T08:00:00');
    const args = {
      ...base, chosenCourseIds: ['math'], coursePriorities: [], offeringPriorities: {},
      evaluations: [savedA, savedB, m1], selectedOfferingIds: ['kept-a', 'kept-b'],
    };
    const result = suggestSmartSchedules(args);
    expect(result.options).toEqual([]);
    expect(result.retainedClashCourseIds).toEqual([]);
    expect(result.retainedConflicts).toMatchObject([
      { kind: 'CLASS', offeringIds: ['kept-a', 'kept-b'] },
      { kind: 'EXAM', offeringIds: ['kept-a', 'kept-b'] },
    ]);
    const previousMath = { ...savedB, courseId: 'math' };
    const replacement = suggestSmartSchedules({ ...args, evaluations: [savedA, previousMath, m1] });
    expect(replacement.retainedConflicts).toEqual([]);
    expect(replacement.options.map(option => option.offeringIds)).toEqual([['math-a']]);
  });

  it('identifies when every verified group for a requested course clashes with saved groups', () => {
    const saved = mk('kept', 'project', 'شنبه', '09:00', '10:00', '۱۴۰۵/۱۱/۱۰ - ۰۸:۰۰');
    const badClass = mk('class-clash', 'math', 'شنبه', '08:30', '09:30');
    const badExam = mk('exam-clash', 'math', 'یکشنبه', '08:00', '09:30', '1405-11-10T08:00:00');
    const params = { ...base, chosenCourseIds: ['math'], selectedOfferingIds: ['kept'] };
    const blocked = suggestSmartSchedules({ ...params, evaluations: [saved, badClass, badExam] });
    expect(blocked.options).toEqual([]);
    expect(blocked.retainedClashCourseIds).toEqual(['math']);
    expect(blocked.missingCourseIds).toEqual([]);
    expect(blocked.unverifiedTimeCourseIds).toEqual([]);
    const unverified = suggestSmartSchedules({ ...params, evaluations: [saved, mk('unknown', 'math', '', '', '')] });
    expect(unverified.retainedClashCourseIds).toEqual([]);
    expect(unverified.unverifiedTimeCourseIds).toEqual(['math']);
  });

  it('reports unverified retained groups without rejecting compatible proposals', () => {
    const unknownClass = mk('kept-class', 'project', '', '', '', '1405-11-10T08:01:00');
    const unknownExam = mk('kept-exam', 'seminar', 'چهارشنبه', '10:00', '11:00', '1405-11-10');
    const known = mk('known', 'workshop', 'چهارشنبه', '12:00', '13:00', '1405-11-10T14:00:00');
    const result = suggestSmartSchedules({
      ...base, chosenCourseIds: ['math'], coursePriorities: [], offeringPriorities: {},
      evaluations: [unknownClass, unknownExam, known, m1],
      selectedOfferingIds: ['kept-class', 'kept-exam', 'known', 'math-a'],
    });
    expect(result.options[0]?.offeringIds).toEqual(['math-a']);
    expect(result.retainedTimingsToVerify).toEqual([
      { offeringId: 'kept-class', courseName: 'project', classTime: true, examTime: false },
      { offeringId: 'kept-exam', courseName: 'seminar', classTime: false, examTime: true },
    ]);
  });

  it('excludes a conflicting local ISO exam and keeps a later alternative',()=>{
    const result=suggestSmartSchedules({...base,evaluations:[
      mk('math-a','math','شنبه','08:00','10:00','۱۴۰۵/۱۱/۱۰ - ۰۸:۰۰'),
      mk('physics-a','physics','یکشنبه','09:00','11:00','1405-11-10T08:00:00'),
      mk('physics-b','physics','یکشنبه','09:00','11:00','1405-11-10T08:01'),
    ]});
    expect(result.options.map(option=>option.offeringIds)).toEqual([['math-a','physics-b']]);
  });
  it('برنامه ناقص و زمان نامعتبر را به عنوان برنامه قطعی معرفی نمی‌کند',()=>{
    const unknown=suggestSmartSchedules({...base,evaluations:[mk('math-a','math','','',''),p1]});
    expect(unknown.options).toEqual([]);
    expect(unknown.unverifiedTimeCourseIds).toEqual(['math']);
    const missing=suggestSmartSchedules({...base,evaluations:[m1,{...p1,isEligible:false}]});
    expect(missing.options).toEqual([]);
    expect(missing.missingCourseIds).toEqual(['physics']);
  });
  it('اگر سه روز اجباری است، آن را برنامه دو روزه اعلام نمی‌کند',()=>{
    const three=[mk('a','a','شنبه'),mk('b','b','دوشنبه'),mk('c','c','چهارشنبه')];
    const props={...base,chosenCourseIds:['a','b','c'],coursePriorities:[],evaluations:three,offeringPriorities:{}};
    expect(suggestSmartSchedules({...props,maxDays:2}).options).toEqual([]);
    expect(suggestSmartSchedules({...props,maxDays:3}).options).toHaveLength(1);
  });
});

describe('exam coverage of each student schedule suggestion', () => {
  it('identifies only the suggested groups whose exam start cannot be compared', () => {
    const result = suggestSmartSchedules({
      ...base, evaluations: [
        mk('known', 'math', 'شنبه', '08:00', '10:00', '۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰'),
        mk('date-only', 'physics', 'شنبه', '10:00', '12:00', '2026-04-10'),
        mk('valid-local', 'physics', 'شنبه', '10:00', '12:00', '2026-04-10T09:00:00'),
        mk('invalid', 'physics', 'یکشنبه', '10:00', '12:00', '2026-02-31T09:00'),
      ],
    });
    const suggestions = new Map(result.options.map(option => [option.offeringIds[1], option.unverifiedExamOfferingIds]));
    expect(suggestions.get('date-only')).toEqual(['date-only']);
    expect(suggestions.get('invalid')).toEqual(['invalid']);
    expect(suggestions.get('valid-local')).toEqual([]);
    const byGroup = new Map(result.options.map(option => [option.offeringIds[1], option.examEndsToVerify.map(row => row.offeringId)]));
    expect(byGroup.get('date-only')).toEqual(['known']);
    expect(byGroup.get('invalid')).toEqual(['known']);
    expect(byGroup.get('valid-local')).toEqual(['known', 'valid-local']);
  });
  it.each([
    ['۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰', '2026-04-10T09:00', true, true],
    ['2026-04-10 08:00 - 09:00', '2026-04-10T09:00', false, true],
    ['2026-04-10 08:00 - 09:01', '2026-04-10T09:00', false, false],
    ['2026-04-10T08:00', '2026-04-11T09:00', false, true],
  ])('distinguishes unresolved exam pairs from adjacent, overlapping and different-day exams', (first, second, needsReview, available) => {
    const saved = mk('kept', 'outside', 'چهارشنبه', '08:00', '10:00', first);
    const proposed = mk('candidate', 'math', 'شنبه', '08:00', '10:00', second);
    const result = suggestSmartSchedules({
      ...base, chosenCourseIds: ['math'], selectedOfferingIds: ['kept'], evaluations: [saved, proposed],
    });
    expect(result.options).toHaveLength(available ? 1 : 0);
    if (!available) return;
    expect(result.options[0].offeringIds).toEqual(['candidate']);
    expect(result.options[0].unverifiedExamOfferingIds).toEqual([]);
    expect(result.options[0].unverifiedExamPairs).toEqual(needsReview
      ? [{ offeringIds: ['candidate', 'kept'], courseNames: ['math', 'outside'], date: '2026/04/10' }]
      : []);
  });

  it('flags an invalid exam range for verification without removing the candidate schedule', () => {
    const result = suggestSmartSchedules({
      ...base, evaluations: [
        mk('known', 'math', 'شنبه', '08:00', '10:00', '۱۴۰۵/۰۱/۲۱ - ۰۸:۰۰'),
        mk('invalid-range', 'physics', 'شنبه', '10:00', '12:00', '2026-04-10 08:00 - 07:59'),
      ],
    });
    expect(result.options).toHaveLength(1);
    expect(result.options[0].offeringIds).toEqual(['known', 'invalid-range']);
    expect(result.options[0].unverifiedExamOfferingIds).toEqual(['invalid-range']);
  });
});

it('withholds suggestions when a saved group has no current evaluation', () => {
  const result = suggestSmartSchedules({
    ...base,
    selectedOfferingIds: ['missing-saved', 'math-a', 'missing-saved'],
  });
  expect(result.options).toEqual([]);
  expect(result.unverifiedSavedOfferingIds).toEqual(['missing-saved']);
  expect(result.approximate).toBe(false);
  expect(suggestSmartSchedules({ ...base, selectedOfferingIds: ['math-a'] }).options).not.toEqual([]);
});

it('does not propose a whole plan that retains two groups of one course', () => {
  const projectA = mk('kept-a', 'project', 'دوشنبه');
  const projectB = mk('kept-b', 'project', 'چهارشنبه');
  const result = suggestSmartSchedules({
    ...base,
    evaluations: [...base.evaluations, projectA, projectB],
    selectedOfferingIds: ['kept-a', 'kept-b'],
  });
  expect(result.options).toEqual([]);
  expect(result.duplicateRetainedCourseIds).toEqual(['project']);
  expect(result.retainedConflicts).toEqual([]);
  const replacement = suggestSmartSchedules({
    ...base,
    evaluations: [...base.evaluations, { ...projectA, courseId: 'math' }, { ...projectB, courseId: 'math' }],
    selectedOfferingIds: ['kept-a', 'kept-b'],
  });
  expect(replacement.duplicateRetainedCourseIds).toEqual([]);
  expect(replacement.options).not.toEqual([]);
});


describe('eligibility of saved groups that the suggestion would keep', () => {
  it.each(['ALREADY_PASSED', 'NOT_IN_CURRICULUM', 'NEEDS_REVIEW'] as const)(
    'withholds a suggestion that would retain a group marked %s',
    (overallStatus) => {
      const retained = {
        ...mk('saved-seminar', 'seminar', 'چهارشنبه'),
        overallStatus, isEligible: false, canSelect: false,
      };
      const args = { ...base, selectedOfferingIds: [retained.offeringId], evaluations: [retained, ...base.evaluations] };
      const proposal = suggestSmartSchedules(args);
      expect(proposal.options).toEqual([]);
      expect(proposal.ineligibleRetainedOfferings).toEqual([
        { offeringId: 'saved-seminar', courseName: 'seminar', reason: overallStatus },
      ]);
      expect(suggestSmartSchedules({ ...args, selectedOfferingIds: [] }).options.length).toBeGreaterThan(0);
    },
  );

  it('lets a valid group replace an ineligible saved group of a requested course', () => {
    const savedMath = { ...m2, overallStatus: 'NEEDS_REVIEW' as const, isEligible: false, canSelect: false };
    const proposal = suggestSmartSchedules({ ...base, evaluations: [m1, savedMath, p1], selectedOfferingIds: [savedMath.offeringId] });
    expect(proposal.ineligibleRetainedOfferings).toEqual([]);
    expect(proposal.options.map(option => option.offeringIds)).toEqual([['math-a', 'physics-a']]);
  });

  it('leaves potentially resolvable corequisites to whole-plan validation', () => {
    const retained = {
      ...mk('later-lab', 'laboratory', 'چهارشنبه'),
      overallStatus: 'BLOCKED_COREQUISITE' as const, isEligible: false, canSelect: false,
    };
    const proposal = suggestSmartSchedules({
      ...base, evaluations: [retained, m1, p1], selectedOfferingIds: [retained.offeringId],
    });
    expect(proposal.ineligibleRetainedOfferings).toEqual([]);
    expect(proposal.options.map(option => option.offeringIds)).toEqual([['math-a', 'physics-a']]);
  });
});

describe('confirmed credit ceiling for a complete smart proposal', () => {
  const withUnits = (row: CourseEligibilityResult, units: number, isExtraUnit = false) => ({ ...row, units, isExtraUnit });
  const retained = withUnits(mk('kept-credit', 'seminar', 'چهارشنبه', '10:00', '11:00'), 2);
  const oldMath = withUnits(mk('old-math', 'math', 'شنبه', '14:00', '15:00'), 3);
  const args = {
    ...base,
    evaluations: [retained, withUnits(m1, 3), withUnits(p1, 4), oldMath],
    selectedOfferingIds: [retained.offeringId, oldMath.offeringId],
    academicMaxUnits: 8,
  };
  it('counts retained courses and one group per chosen course, and withholds an over-limit option', () => {
    const result = suggestSmartSchedules(args);
    expect(result.creditLimitBlock).toEqual({ totalUnits: 9, maxUnits: 8 });
    expect(result.options).toEqual([]);
  });
  it('allows the exact limit, without counting replaced sections twice', () => {
    const result = suggestSmartSchedules({ ...args, academicMaxUnits: 9 });
    expect(result.creditLimitBlock).toBeNull();
    expect(result.options.length).toBeGreaterThan(0);
  });
  it('uses only explicit extra-unit flags, and never invents missing or inconsistent course facts', () => {
    for (const evaluations of [
      [withUnits(retained, 2, true), withUnits(m1, 3), withUnits(p1, 4), oldMath],
      [{ ...retained, isExtraUnit: undefined }, withUnits(m1, 3), withUnits(p1, 4), oldMath],
      [retained, withUnits(m1, 3), withUnits(m2, 1), withUnits(p1, 4), oldMath],
    ]) {
      const result = suggestSmartSchedules({ ...args, evaluations });
      expect(result.creditLimitBlock).toBeNull();
      expect(result.options.length).toBeGreaterThan(0);
    }
    for (const academicMaxUnits of [null, 0, NaN, -1, Infinity, '8']) {
      const result = suggestSmartSchedules({ ...args, academicMaxUnits: academicMaxUnits as number | null });
      expect(result.creditLimitBlock).toBeNull();
      expect(result.options.length).toBeGreaterThan(0);
    }
  });
});

it('preserves ranking, retained groups and uncertain exams for a wide, bounded search', () => {
  const weekdays = ['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه'];
  const chosenCourseIds = Array.from({length:8},(_,i)=>'course-'+i);
  const two = (n: number) => String(n).padStart(2,'0');
  const evaluations = chosenCourseIds.flatMap((id,i)=>Array.from({length:18},(_,j)=>({
    ...mk('g-'+i+'-'+j, id, weekdays[(j+i)%weekdays.length],
      two(7+i)+':'+two(j%5*5), two(8+i)+':'+two(j%5*3),
      j%6===0?'2026-04-10 - 08:15:30 - 09:00':j%4===0?'۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰':'2026-04-'+two(11+i)+' '+two(8+j%5)+':00'),
    units:3, isExtraUnit:false,
  })));
  const retained = {...evaluations[0],offeringId:'retained',courseId:'other',startTime:'06:00',endTime:'07:00'};
  const common = {
    chosenCourseIds, coursePriorities:[...chosenCourseIds].reverse(), evaluations:[...evaluations,retained],
    offeringPriorities:Object.fromEntries(chosenCourseIds.map((id,i)=>[id,['g-'+i+'-4','g-'+i+'-11']])),
    maxDays:3 as const, selectedOfferingIds:[retained.offeringId], academicMaxUnits:28,
  };
  const shortest = suggestSmartSchedules({...common,criterion:'fewest-days'});
  const teachers = suggestSmartSchedules({...common,criterion:'my-teachers'});
  expect(shortest.approximate && teachers.approximate).toBe(true);
  expect(shortest.options[0]).toMatchObject({
    offeringIds:['g-7-12','g-6-13','g-5-4','g-4-0','g-3-12','g-2-13','g-1-14','g-0-0'],
    days:['شنبه','چهارشنبه'], gapsMinutes:48,
    unverifiedExamOfferingIds:['g-7-12','g-4-0','g-3-12','g-0-0'],
  });
  expect(teachers.options[0]).toMatchObject({
    offeringIds:['g-7-11','g-6-11','g-5-11','g-4-13','g-3-4','g-2-11','g-1-11','g-0-11'],
    gapsMinutes:620, preferencePenalty:9, unverifiedExamOfferingIds:[],
  });
});


it('reports saved groups inside and outside the wishlist without inferring an unknown group', () => {
  const result = savedScheduleReview(['math-a', 'math-a', 'physics-a', 'unknown'], [m1, p1, p2], ['math']);
  expect(result.complete).toBe(false);
  expect(result.retained.map(row => row.offeringId)).toEqual(['physics-a']);
  expect(result.selectedByCourse.get('math')?.map(row => row.offeringId)).toEqual(['math-a']);
  const confirmed = savedScheduleReview(['math-b', 'physics-b'], [m2, p2], ['math']);
  expect(confirmed.complete).toBe(true);
  expect(confirmed.retained.map(row => row.offeringId)).toEqual(['physics-b']);
});

describe('attendance for the entire resulting schedule', () => {
  const kept = mk('kept-other', 'other', 'دوشنبه', '07:00', '08:00');
  const args = { ...base, maxDays: 1 as const, selectedOfferingIds: [kept.offeringId] };

  it('adds retained weekdays without counting them against the wishlist cap', () => {
    const {options} = suggestSmartSchedules({...args, evaluations: [...base.evaluations, kept]});
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      days: ['شنبه'],
      wholePlanDays: ['شنبه', 'دوشنبه'],
      offeringIds: ['math-a', 'physics-a'],
    });
  });

  it('counts shared weekdays once and does not confuse incomplete exams with unknown attendance', () => {
    const sameDay = {...kept, dayOfWeek: 'شنبه'};
    const {options} = suggestSmartSchedules({...args, evaluations: [...base.evaluations, sameDay]});
    expect(options).toHaveLength(1);
    expect(options[0]?.wholePlanDays).toEqual(['شنبه']);
  });

  it('keeps the proposed combination but withholds a total for an unverified retained class time', () => {
    const unverified = {...kept, endTime: ''};
    const {options} = suggestSmartSchedules({...args, evaluations: [...base.evaluations, unverified]});
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({days: ['شنبه'], wholePlanDays: null});
  });
});
