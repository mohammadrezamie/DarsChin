import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { detectPlanConflicts } from '../src/domain/plan-conflicts';
import {
  CLASS_DAYS, CLASS_START_MINUTE, CLASS_END_MINUTE, HOUR_HEIGHT,
  FluidWeekTimetable, isClassPlottable, parseClassMinutes, placeTimedClasses,
} from '../src/components/FluidWeekTimetable';

const a = { id: 'a', title: 'مدارهای الکتریکی', day: 'شنبه', start: '07:30', end: '09:10' };
const b = { id: 'b', title: 'ریاضی', day: 'شنبه', start: '08:05', end: '09:00' };
const c = { id: 'c', title: 'فیزیک', day: 'شنبه', start: '09:10', end: '10:15' };

describe('minute-accurate timetable for the SRBIAU pilot', () => {
  it('uses 07:00–20:00 and accepts arbitrary minute boundaries, including Persian digits', () => {
    expect(CLASS_START_MINUTE).toBe(420);
    expect(CLASS_END_MINUTE).toBe(1200);
    expect(CLASS_DAYS).toContain('جمعه');
    expect(parseClassMinutes('۰۷:۳۵')).toBe(455);
    expect(parseClassMinutes('۲۰:۰۰')).toBe(1200);
    expect(parseClassMinutes('7:05')).toBe(425);
    expect(parseClassMinutes('24:00')).toBeNull();
    expect(parseClassMinutes('نامشخص')).toBeNull();
  });

  it('does not duplicate classes into fixed two-hour slots', () => {
    const placed = placeTimedClasses([a, b, c]);
    expect(placed).toHaveLength(3);
    const first = placed.find(row => row.id === 'a')!;
    const overlap = placed.find(row => row.id === 'b')!;
    const sequential = placed.find(row => row.id === 'c')!;
    expect(first.top).toBe(0.5 * HOUR_HEIGHT);
    expect(first.height).toBeCloseTo(100 / 60 * HOUR_HEIGHT);
    expect(overlap.lanes).toBe(2);
    expect(first.lane).not.toBe(overlap.lane);
    expect(sequential.lanes).toBe(1);
    expect(sequential.top).toBeCloseTo(130 / 60 * HOUR_HEIGHT);
  });

  it('gives editable desktop timetable users removal controls outside clipped short blocks', () => {
    const entries = [{ ...a, subtitle: 'گروه ۱' }, { ...b, subtitle: 'گروه ۲' }, c];
    const html = renderToStaticMarkup(<FluidWeekTimetable entries={entries} onRemove={() => {}} />);
    const actions = html.match(/<details[^>]*>[\s\S]*?<\/details>/g)?.find(block =>
      block.includes('حذف کلاس‌های کوتاه از برنامه'));
    expect(actions ?? '').toContain(`aria-label="حذف ${b.title} از برنامه"`);
    expect(actions ?? '').toContain(`aria-label="حذف ${c.title} از برنامه"`);
    expect(actions ?? '').toContain('گروه ۲');
    expect(actions ?? '').not.toContain(`aria-label="حذف ${a.title} از برنامه"`);
    expect(html).toContain(`aria-label="حذف ${a.title} از برنامه"`);
    expect(renderToStaticMarkup(<FluidWeekTimetable entries={entries} />))
      .not.toContain('حذف کلاس‌های کوتاه از برنامه');
  });

  it('disables every removal control without hiding timetable or print rows during refresh', () => {
    const offGrid = { ...a, id: 'outside', title: 'کلاس خارج از جدول', start: '06:30' };
    const entries = [a, b, offGrid];
    const render = (removeDisabled: boolean) => renderToStaticMarkup(
      <FluidWeekTimetable entries={entries} onRemove={() => {}} removeDisabled={removeDisabled} />,
    );
    const removalButtons = (html: string) => html.match(/<button[^>]*aria-label="حذف [^"]+ از برنامه"[^>]*>/g) ?? [];
    const idle = removalButtons(render(false));
    const busy = render(true);
    const locked = removalButtons(busy);
    expect(idle).toHaveLength(5);
    expect(locked).toHaveLength(idle.length);
    expect(idle.every(button => !/ disabled=""/.test(button))).toBe(true);
    expect(locked.every(button => / disabled=""/.test(button))).toBe(true);
    expect(busy).toContain('برنامهٔ هفتگی چاپی');
    expect(busy).toContain(offGrid.title);
  });

  it('renders every occupied weekday in a print-only agenda, independent of the mobile selected day', () => {
    const monday = { ...b, day: 'دوشنبه' };
    const unknown = { ...c, day: '', start: '', end: '' };
    const html = renderToStaticMarkup(<FluidWeekTimetable entries={[a, monday, unknown]} onRemove={() => {}} />);
    const agenda = html.match(/<section aria-label="برنامهٔ هفتگی چاپی"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(agenda).toContain('print:block');
    expect(agenda).toContain('شنبه');
    expect(agenda).toContain('دوشنبه');
    expect(agenda).toContain(a.title);
    expect(agenda).toContain(monday.title);
    expect(agenda).toContain('<time dateTime="08:05">08:05</time>–<time dateTime="09:00">09:00</time>');
    expect(agenda).not.toContain('<button');
    expect(agenda).not.toContain(unknown.title);
    expect(html).toContain('aria-label="کلاس‌های بدون زمان یا خارج از محدوده"');
    expect(html).toContain(unknown.title);
    const outside = html.match(/<section aria-label="کلاس‌های بدون زمان یا خارج از محدوده"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(outside).toContain('print:grid-cols-1');
    expect(outside).toContain('print:break-inside-avoid');
    expect(outside).toContain('[overflow-wrap:anywhere]');
    expect(outside).not.toContain('truncate');
  });

  it('exposes the horizontally scrollable desktop grid as a named keyboard stop', () => {
    const html = renderToStaticMarkup(<FluidWeekTimetable entries={[a]} onRemove={() => {}} />);
    const grid = html.match(/<div[^>]*aria-label="برنامهٔ پیوستهٔ هفتگی از ساعت ۷ تا ۲۰"[^>]*>/)?.[0] ?? '';
    expect(grid).toContain('role="region"');
    expect(grid).toContain('tabindex="0"');
    expect(grid).toContain('focus-visible:');
  });

  it('makes the selected mobile day panel keyboard reachable even when its agenda is empty', () => {
    const offGrid = { ...a, day: '', start: '', end: '' };
    for (const entries of [[offGrid], [a]]) {
      const html = renderToStaticMarkup(<FluidWeekTimetable entries={entries} />);
      const panel = html.match(/<div[^>]*role="tabpanel"[^>]*>/)?.[0] ?? '';
      expect(panel).toContain('tabindex="0"');
      expect(panel).toContain('focus-visible:');
      const selectedTab = html.match(/<button[^>]*aria-selected="true"[^>]*>/)?.[0] ?? '';
      const id = selectedTab.match(/ id="([^"]+)"/)?.[1];
      expect(id).toBeTruthy();
      expect(panel).toContain(`aria-labelledby="${id}"`);
    }
  });

  it('identifies off-grid removal targets and associates their distinct group context', () => {
    const unknown = { ...a, id: 'outside-1', day: '', start: '', end: '', subtitle: 'گروه ۱' };
    const late = { ...a, id: 'outside-2', day: 'جمعه', start: '20:00', end: '21:00', subtitle: 'گروه ۲' };
    const html = renderToStaticMarkup(<FluidWeekTimetable entries={[unknown, late]} onRemove={() => {}} />);
    const section = html.match(/<section aria-label="کلاس‌های بدون زمان یا خارج از محدوده"[\s\S]*?<\/section>/)?.[0] ?? '';
    const buttons = [...section.matchAll(/<button[^>]*>/g)].map(result => result[0]);
    expect(buttons).toHaveLength(2);
    const descriptions = buttons.map(button => button.match(/ aria-describedby="([^"]+)"/)?.[1]);
    expect(new Set(descriptions).size).toBe(2);
    for (const [index, button] of buttons.entries()) {
      expect(button).toContain(`aria-label="حذف ${a.title} از برنامه"`);
      expect(section).toContain(`id="${descriptions[index]}"`);
    }
    expect(section).toContain('گروه ۱');
    expect(section).toContain('گروه ۲');
    expect(renderToStaticMarkup(<FluidWeekTimetable entries={[unknown, late]} />)).not.toContain('aria-describedby=');
  });

  it('keeps undated, incomplete and out-of-range classes visible outside the grid', () => {
    const unknown = { id: 'unknown', title: 'پروژه', day: 'نامشخص', start: '', end: '' };
    const before = { id: 'before', title: 'کلاس زودهنگام', day: 'شنبه', start: '06:30', end: '08:30' };
    const late = { id: 'late', title: 'کلاس شبانه', day: 'جمعه', start: '19:30', end: '20:30' };
    const invalid = { id: 'invalid', title: 'زمان معکوس', day: 'یکشنبه', start: '12:00', end: '10:00' };
    expect([unknown, before, late, invalid].every(row => !isClassPlottable(row))).toBe(true);
    expect(placeTimedClasses([a, unknown, before, late, invalid])).toHaveLength(1);
    const html = renderToStaticMarkup(<FluidWeekTimetable entries={[a, unknown, before, late, invalid]} />);
    expect(html).toContain('07:00');
    expect(html).toContain('20:00');
    for (const row of [unknown, before, late, invalid]) expect(html).toContain(row.title);
    expect(html).toContain('خارج از بازه');
    expect(html.match(/خارج از ساعت نمایش جدول/g)).toHaveLength(2);
    expect(html).toContain('بازهٔ ساعت معتبر نیست');
    expect(html).not.toContain('<time dateTime="12:00">12:00</time>–<time dateTime="10:00">10:00</time>');
    expect(html).toContain('<time dateTime="06:30">06:30</time>–<time dateTime="08:30">08:30</time>');
    expect(html).toContain('<time dateTime="19:30">19:30</time>–<time dateTime="20:30">20:30</time>');
  });
  it.each([' يك شنبه ', ' يک شنبه '])('plots an imported weekday spelling %s in both timetable layouts', day => {
    const imported = { ...a, day, start: '٠٨:٠٥', end: '۰۹:۱۵' };
    const native = { ...b, day: 'یکشنبه', start: '08:30', end: '09:30' };
    expect(detectPlanConflicts([imported, native].map(row => ({
      id: row.id, courseId: row.id, dayOfWeek: row.day, startTime: row.start, endTime: row.end,
    })))).toMatchObject([{ kind: 'CLASS', offeringIds: [imported.id, native.id] }]);

    const html = renderToStaticMarkup(<FluidWeekTimetable entries={[imported]} />);
    const selected = html.match(/<button[^>]*aria-selected="true"[^>]*>[\s\S]*?<\/button>/)?.[0];
    expect(selected).toContain('یکشنبه');
    expect(html).toContain(`title="${imported.title} — ${imported.start} تا ${imported.end}"`);
    expect(html).not.toContain('aria-label="کلاس‌های بدون زمان یا خارج از محدوده"');
    expect(placeTimedClasses([imported, native]).map(row => row.lanes)).toEqual([2, 2]);
  });

});

it('uses valid time elements for compact, printable, and off-grid localized class times', () => {
  const html = renderToStaticMarkup(<FluidWeekTimetable entries={[
    { ...a, start: '۷:۳۰', end: '٠٧:٤٥' },
    { ...b, day: 'هفتهٔ بعد', start: '۰۶:۰۰', end: '۰۶:۳۰' },
  ]} onRemove={() => {}} />);
  expect(html.match(/<time dateTime="07:30">۷:۳۰<\/time>/g)?.length).toBeGreaterThanOrEqual(3);
  expect(html).toContain('<time dateTime="07:45">٠٧:٤٥</time>');
  expect(html).toContain('<time dateTime="06:00">۰۶:۰۰</time>');
  expect(html).toContain('روز کلاس تأیید نشده');
  expect(html).toContain('sr-only');
});

it('keeps adjacent minute-long classes separate and exposes tiny classes in read-only details', () => {
  const first = { ...a, start: '08:00', end: '08:01' };
  const second = { ...b, start: '08:01', end: '08:02' };
  const html = renderToStaticMarkup(<FluidWeekTimetable entries={[first, second]} />);
  const styles = [...html.matchAll(/data-timetable-block="[^"]+"[^>]*style="top:([.0-9]+)px;height:([.0-9]+)px/g)]
    .map(match => [Number(match[1]), Number(match[2])]);
  expect(styles).toHaveLength(2);
  expect(styles[0][0] + styles[0][1]).toBeLessThanOrEqual(styles[1][0] + 1e-8);
  expect(styles[0][1]).toBeLessThan(1);
  const details = html.match(/<details class="hidden[^"]*">[\s\S]*?<\/details>/)?.[0] ?? '';
  expect(details).toContain('جزئیات کلاس‌های کوتاه');
  expect(details).toContain('<time dateTime="08:00">08:00</time>');
  expect(details).toContain(first.title);
  expect(details).toContain(second.title);
  expect(details).not.toContain('حذف');
});
