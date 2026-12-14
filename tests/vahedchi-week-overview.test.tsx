import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {summarizeVisibleWeek,weekCourseTone} from '../src/brand/weekly-overview-model';
import {VahedchiWeekOverview,formatOccupiedMinutes} from '../src/components/VahedchiWeekOverview';

describe('semester workspace visible week summary',()=>{
 const rows=[
  {day:'شنبه',start:'۰۹:۰۰',end:'۱۰:۰۰',conflict:true},
  {day:'شنبه',start:'09:30',end:'10:30',conflict:true},
  {day:'یکشنبه',start:'10:00',end:'11:00'},
  {day:'',start:'',end:''},
 ];
 it('unions overlaps without double counting, preserves seven days and off-grid count',()=>{
  const result=summarizeVisibleWeek(rows);
  expect(result).toMatchObject({visible:3,outside:1,occupiedMinutes:150,daysWithClasses:2});
  expect(result.days).toHaveLength(7);
  expect(result.days[0]).toEqual({day:'شنبه',count:2,minutes:90,conflicts:2});
  expect(result.days[1]).toEqual({day:'یکشنبه',count:1,minutes:60,conflicts:0});
  expect(result.days[6]).toEqual({day:'جمعه',count:0,minutes:0,conflicts:0});
 });
 it('handles nested, adjacent and disjoint intervals and real weekday variants',()=>{
  const result=summarizeVisibleWeek([
   {day:'سه شنبه',start:'07:00',end:'10:00'},
   {day:'سه‌شنبه',start:'08:00',end:'09:00'},
   {day:'سه‌شنبه',start:'10:00',end:'11:00'},
   {day:'سه‌شنبه',start:'19:30',end:'20:00'},
   {day:'سه‌شنبه',start:'06:00',end:'08:00'},
   {day:'سه‌شنبه',start:'09:00',end:'08:00'},
   {day:'نامشخص',start:'09:00',end:'10:00'},
  ]);
  expect(result).toMatchObject({visible:4,outside:3,occupiedMinutes:270,daysWithClasses:1});
  expect(result.days[3].minutes).toBe(270);
 });
 it('has a distinct empty state, localized duration and stable decorative tones',()=>{
  expect(summarizeVisibleWeek([])).toMatchObject({visible:0,outside:0,occupiedMinutes:0,daysWithClasses:0});
  expect(formatOccupiedMinutes(0)).toBe('۰ دقیقه');expect(formatOccupiedMinutes(90)).toBe('۱ ساعت و ۳۰ دقیقه');
  expect(weekCourseTone('ریاضی')).toBe(weekCourseTone('ریاضی'));
  expect(['iris','mint','sand','sky']).toContain(weekCourseTone('ریاضی'));
 });
 it('uses textual counts, durations and conflict labels, not color alone',()=>{
  const html=renderToStaticMarkup(<VahedchiWeekOverview entries={rows}/>);
  expect(html).toContain('data-occupied-minutes="150"');expect(html).toContain('data-outside-count="1"');
  expect(html).toContain('دارای تداخل');expect(html).toContain('زمان‌های هم‌پوشان فقط یک بار');
  expect(html).toContain('کلاس با زمان نامشخص یا خارج از محدوده');
  expect(html).toContain('روز بدون کلاس زمان‌دار به معنی آزاد بودن قطعی آن روز نیست.');
  expect(html.match(/data-week-day=/g)).toHaveLength(7);
 });
});
