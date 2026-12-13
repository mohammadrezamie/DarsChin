import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {CohortAllocationDemo} from '../src/components/CohortAllocationDemo';
import {CohortAllocationPreview} from '../src/components/CohortAllocationPreview';
describe('synthetic intake allocation workbench',()=>{it('shows required courses, manual and suggested patterns, and blocks empty handoff',()=>{
 const html=renderToStaticMarkup(<CohortAllocationDemo/>);
 for(const label of ['الگوچین انتخاب واحد ورودی جدید','پیشنهاد الگوی بعدی','ساخت دستی الگو','ریاضی ۱','اقتصاد مهندسی','پیش‌نمایش تحویل الگوها به آموزش','این الگوها رزرو یا ثبت رسمی نیستند'])expect(html).toContain(label);
 expect(html).toContain('برای تهیه بسته، الگوها و ظرفیت‌های مشترک باید بدون هشدار باشند.');
});});

it('initially blocks download, exposes capacity table and defers the editor until expansion',()=>{
 const html=renderToStaticMarkup(<CohortAllocationDemo/>);
 expect(html).toContain('data-handoff-ready="false"');
 expect(html).toContain('جدول ظرفیت گروه‌ها');expect(html).toContain('scope="row"');
 expect(html).not.toContain('دریافت بسته نمونه CSV');
 expect(renderToStaticMarkup(<CohortAllocationPreview/>)).not.toContain('data-cohort-allocation');
});
