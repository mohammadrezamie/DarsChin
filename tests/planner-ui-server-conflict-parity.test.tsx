import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SchedulePlanner } from '../src/components/SchedulePlanner';
import { detectPlanConflicts, normalizedExamDay } from '../src/domain/plan-conflicts';
import type { CourseEligibilityResult } from '../src/types';

const offering=(id:string,courseId:string,overrides:Partial<CourseEligibilityResult>={}):CourseEligibilityResult=>({
  offeringId:id,courseId,courseName:'درس '+courseId,courseCode:'SYN-'+courseId,
  groupCode:id,instructor:'Synthetic professor',units:2,category:'تخصصی',
  dayOfWeek:'شنبه',startTime:'09:00',endTime:'10:30',
  capacity:30,enrolledCount:0,overallStatus:'AVAILABLE',
  canSelect:true,isEligible:true,primaryReason:'',allReasons:[],
  missingPrerequisites:[],missingCorequisites:[],
  ...overrides,
});
const html=(rows:CourseEligibilityResult[])=>renderToStaticMarkup(
  <SchedulePlanner evaluations={rows} selectedOfferingIds={rows.map(item=>item.offeringId)}
    onToggleScheduleOffering={()=>{}} onClearSchedule={()=>{}} />
);
describe('planner UI and API must agree about real scheduling conflicts',()=>{
  it('displays the same confirmed overlap when Farsi day spellings and digit sets differ',()=>{
    const rows=[
      offering('a','course-a',{dayOfWeek:'سه‌شنبه',startTime:'۰۹:۰۰',endTime:'۱۰:۳۰'}),
      offering('b','course-b',{dayOfWeek:'سهشنبه',startTime:'09:10',endTime:'11:00'}),
    ];
    expect(detectPlanConflicts(rows.map(row=>({
      id:row.offeringId,courseId:row.courseId,dayOfWeek:row.dayOfWeek,
      startTime:row.startTime,endTime:row.endTime,examDate:row.examDate,
    })))).toHaveLength(1);
    expect(html(rows)).toContain('تداخل ساعت کلاسی');
  });
  it('reports only the shared class time, whichever offering is listed first', () => {
    const first = offering('a', 'a', { dayOfWeek: ' سهشنبه ', startTime: '۰۹:۰۰', endTime: '۱۰:۳۰' });
    const second = offering('b', 'b', { dayOfWeek: 'سه‌شنبه', startTime: '09:20', endTime: '11:00' });
    for (const rows of [[first, second], [second, first]]) {
      const banner = html(rows).match(/<strong>تداخل کلاسی:<\/strong>[^<]+<bdi[^>]*>[^<]+<\/bdi>/)?.[0] ?? '';
      expect(banner).toContain('سه‌شنبه');
      expect(banner).toContain('09:20–10:30');
      expect(banner).not.toContain('09:00');
      expect(banner).not.toContain('11:00');
    }
  });

  it('distinguishes same-day exam warnings from verified same-start-time collisions',()=>{
    const first=offering('a','a',{dayOfWeek:'',startTime:'',endTime:'',examDate:'۱۴۰۵/۱/۲۱ - ۰۹:۰۰'});
    const other=offering('b','b',{dayOfWeek:'',startTime:'',endTime:'',examDate:'1405/01/21 - 11:00'});
    expect(normalizedExamDay(first.examDate)).toBe('1405/01/21');
    expect(normalizedExamDay(other.examDate)).toBe('1405/01/21');
    expect(detectPlanConflicts([{
      id:first.offeringId,courseId:first.courseId,dayOfWeek:first.dayOfWeek,
      startTime:first.startTime,endTime:first.endTime,examDate:first.examDate,
    },{
      id:other.offeringId,courseId:other.courseId,dayOfWeek:other.dayOfWeek,
      startTime:other.startTime,endTime:other.endTime,examDate:other.examDate,
    }])).toHaveLength(0);
    expect(html([first,other])).toContain('همزمانی روز امتحان');
    expect(html([first,other])).not.toContain('تداخل دقیق زمان امتحان');
    const exact={...other,examDate:'1405/01/21 - 09:00'};
    expect(html([first,exact])).toContain('تداخل دقیق زمان امتحان');
  });
  it('warns about exams on the same day across calendar formats without labeling different times a clash', () => {
    const first = offering('a', 'a', { examDate: '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰' });
    const other = offering('b', 'b', { dayOfWeek: 'یکشنبه', examDate: '2026-04-10T11:00:00' });
    const rendered = html([first, other]);
    expect(rendered).toContain('همزمانی روز امتحان');
    expect(rendered).not.toContain('تداخل دقیق زمان امتحان');
    expect(html([first, { ...other, examDate: '2026-04-10T09:00:00' }])).toContain('تداخل دقیق زمان امتحان');
    const invalidRange = html([first, { ...other, examDate: '2026-04-10 09:00 - 08:00' }]);
    expect(invalidRange).toContain('همزمانی روز امتحان');
    expect(invalidRange).not.toContain('تداخل دقیق زمان امتحان');
  });

  it('shows a confirmed exam clash, not a same-day advisory, for overlapping published windows', () => {
    const first = offering('a', 'a', { examDate: '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰' });
    const second = offering('b', 'b', { dayOfWeek: 'یکشنبه', examDate: '2026-04-10 10:00 - 11:00' });
    const result = html([first, second]);
    expect(result).toContain('تداخل دقیق زمان امتحان');
    expect(result).not.toContain('همزمانی روز امتحان');
    for (const later of ['2026-04-10 10:30 - 11:00', '2026-04-10T10:30', '2026-04-10 12:00 - 14:00']) {
      const confirmed = {...second, examDate: later};
      for (const pair of [[first, confirmed], [confirmed, first]]) {
        const adjacent = html(pair);
        expect(adjacent).not.toContain('تداخل دقیق زمان امتحان');
        expect(adjacent).not.toContain('همزمانی روز امتحان');
      }
    }
    const earlierWithoutEnd = html([first, {...second, examDate: '2026-04-10T08:30'}]);
    expect(earlierWithoutEnd).toContain('همزمانی روز امتحان');
    expect(earlierWithoutEnd).not.toContain('تداخل دقیق زمان امتحان');
  });
  it('does not invent conflicts for unannounced classes or back-to-back lessons',()=>{
    const rows=[
      offering('a','a',{dayOfWeek:'شنبه',startTime:'09:00',endTime:'10:00',examDate:undefined}),
      offering('b','b',{dayOfWeek:'شنبه',startTime:'10:00',endTime:'11:00',examDate:undefined}),
      offering('c','c',{dayOfWeek:'',startTime:'',endTime:'',examDate:undefined}),
    ];
    expect(html(rows)).not.toContain('تداخل ساعت کلاسی');
    expect(html(rows)).not.toContain('تداخل دقیق زمان امتحان');
  });
});

it('retains the confirmed class clash on each affected row outside the visual time grid', () => {
  const rows = [
    offering('early-a', 'early-a', { startTime: '06:20', endTime: '06:55' }),
    offering('early-b', 'early-b', { startTime: '06:35', endTime: '07:05' }),
    offering('unknown', 'unknown', { startTime: '', endTime: '' }),
  ];
  const output = renderToStaticMarkup(<SchedulePlanner evaluations={rows}
    selectedOfferingIds={rows.map(row => row.offeringId)} onToggleScheduleOffering={() => {}}
    onClearSchedule={() => {}} hidePriorityTab />);
  const outside = output.match(/<section aria-label="کلاس‌های بدون زمان یا خارج از محدوده"[\s\S]*?<\/section>/)?.[0] ?? '';
  expect(Boolean(outside)).toBe(true);
  expect(outside.includes('درس early-a')).toBe(true);
  expect(outside.includes('درس early-b')).toBe(true);
  expect(outside.includes('درس unknown')).toBe(true);
  expect(outside.match(/دارای تداخل کلاسی/g)).toHaveLength(2);
  expect(outside.split('درس unknown')[1]?.includes('دارای تداخل کلاسی')).toBe(false);
});
