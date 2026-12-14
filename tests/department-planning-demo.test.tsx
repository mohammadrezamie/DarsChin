import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {DepartmentPlanningDemo} from '../src/components/DepartmentPlanningDemo';
describe('synthetic department planning workspace',()=>{
 it('renders editable offering groups, simultaneous sessions and explicit unknown demand',()=>{
  const html=renderToStaticMarkup(<DepartmentPlanningDemo/>);
  for(const label of ['برنامه‌ریزی ارائه ترم آینده','کاملاً','افزودن گروه نمونه','برنامه هفتگی گروه','بار تدریس نمونه'])if(label!=='کاملاً')expect(html).toContain(label);
  expect(html).toContain('تمام نام‌ها، ظرفیت‌ها، تقاضا و سقف‌های تدریس ساختگی هستند');
  expect(html).toContain('تقاضا: نامشخص');
  expect(html).not.toContain('درس عمومی نمونه');
  expect(html).not.toContain('انتشار برنامه');
  expect(html).toContain('aria-label="استاد"');
  expect(html).toContain('محاسبه پیشنهاد نمونه');
  expect(html).toContain('بازکردن مدیریت منابع تدریس');
  expect(html).toContain('نسخه‌بندی و تأیید نمونه');
  expect(html).toContain('نسخه‌ها فقط در حافظه این صفحه هستند');
  expect(html).not.toContain('افزودن پیشنهاد به پیش‌نویس نمونه');
 });
});

it('exposes an accessible coverage table and distinguishes readiness from approval',()=>{
 const html=renderToStaticMarkup(<DepartmentPlanningDemo/>);
 expect(html).toContain('data-review-ready="true"');expect(html).toContain('aria-label="جدول پوشش تقاضا"');
 expect(html).toContain('scope="row"');expect(html).toContain('ظرفیت تأییدنشده');
 expect(html).toContain('آمادهٔ ثبت نسخه و بررسی آزمایشی');
});

it('displays independent section shortages in the actual preview',()=>{
 const html=renderToStaticMarkup(<DepartmentPlanningDemo/>);
 for(const label of ['گروه موردنیاز','گروه معتبر','کسری گروه','مازاد گروه'])expect(html).toContain(label);
 expect(html).toContain('data-remaining-sections="1"');expect(html).toContain('data-remaining-sections="unknown"');
});

it('renders the seven-day timeline and independent provisional credit-rule preview',()=>{
 const html=renderToStaticMarkup(<DepartmentPlanningDemo/>);
 expect(html.match(/data-week-day=/g)).toHaveLength(7);expect(html).toContain('data-week-lanes="2"');expect(html.match(/data-department-session=/g)).toHaveLength(2);
 expect(html).toContain('data-department-slot-preview');expect(html.match(/data-theory-slot=/g)).toHaveLength(4);expect(html).toContain('data-provisional="true"');
});
