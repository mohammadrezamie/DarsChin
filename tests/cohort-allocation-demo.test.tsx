import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {CohortAllocationDemo} from '../src/components/CohortAllocationDemo';
describe('synthetic intake allocation workbench',()=>{it('shows required courses, manual and suggested patterns, and blocks empty handoff',()=>{
 const html=renderToStaticMarkup(<CohortAllocationDemo/>);
 for(const label of ['الگوچین انتخاب واحد ورودی جدید','پیشنهاد الگوی بعدی','ساخت دستی الگو','ریاضی ۱','اقتصاد مهندسی','پیش‌نمایش تحویل الگوها به آموزش','این الگوها رزرو یا ثبت رسمی نیستند'])expect(html).toContain(label);
 expect(html).toContain('برای تهیه بسته، الگوها و ظرفیت‌های مشترک باید بدون هشدار باشند.');
});});
