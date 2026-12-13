import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExamCalendar } from '../src/components/ExamCalendar';
import { SchedulePlanner } from '../src/components/SchedulePlanner';

describe('student schedule with no selected groups', () => {
  it('explains why the weekly timetable is empty rather than rendering a blank grid', () => {
    const html = renderToStaticMarkup(<SchedulePlanner evaluations={[]} selectedOfferingIds={[]}
      onToggleScheduleOffering={() => {}} onClearSchedule={() => {}} hidePriorityTab />);
    expect(html).toContain('هنوز گروهی به برنامه اضافه نشده است.');
    expect(html).not.toContain('برنامهٔ پیوستهٔ هفتگی از ساعت ۷ تا ۲۰');
  });

  it('keeps the empty guidance out of tab order but makes it focusable after final removal', () => {
    const html = renderToStaticMarkup(<SchedulePlanner evaluations={[]} selectedOfferingIds={[]}
      onToggleScheduleOffering={() => {}} onClearSchedule={() => {}} hidePriorityTab />);
    expect(html).toMatch(/<p tabindex="-1"[^>]*>هنوز گروهی به برنامه اضافه نشده است/);
  });

  it('does not offer an empty printout from the weekly view', () => {
    const html = renderToStaticMarkup(<SchedulePlanner evaluations={[]} selectedOfferingIds={[]}
      onToggleScheduleOffering={() => {}} onClearSchedule={() => {}} hidePriorityTab />);
    const printButton = html.match(/<button[^>]*id="btnPrintSchedule"[^>]*>/)?.[0] ?? '';
    expect(printButton).toContain('disabled=""');
    expect(printButton).toContain('type="button"');
    expect(printButton).toContain('aria-label="چاپ جدول هفتگی"');
  });

  it('explains why the exam calendar is empty rather than returning a blank view', () => {
    const html = renderToStaticMarkup(<ExamCalendar selectedItems={[]} />);
    expect(html).toContain('برای نمایش تقویم امتحانات، ابتدا گروه‌های موردنظر را به برنامه اضافه کن.');
  });
});

it('offers a nonmutating route to course discovery in empty planner views and uses the selected print brand', () => {
  for (const plannerView of ['timetable', 'exams'] as const) {
    const html = renderToStaticMarkup(<SchedulePlanner evaluations={[]} selectedOfferingIds={[]} plannerView={plannerView}
      onToggleScheduleOffering={() => { throw Error('unexpected mutation'); }} onClearSchedule={() => { throw Error('unexpected clear'); }}
      onOpenOfferings={() => {}} productName="VAHEDCHI" hidePriorityTab />);
    expect(html).toContain('مشاهدهٔ درس‌های ارائه‌شده');
    expect(html).toContain('سامانه تصمیم‌یار انتخاب واحد VAHEDCHI');
    expect(html).toContain('data-planner-view="' + plannerView + '"');
    expect(html).toContain('aria-label="دانلود تقویم امتحانات (ICS)"');
  }
});
