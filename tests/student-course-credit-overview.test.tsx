import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {StudentCourseCreditOverview} from '../src/components/StudentCourseCreditOverview';
const render=(units:number|null,limit:number|null,delta:number|null,canReview=true)=>renderToStaticMarkup(<StudentCourseCreditOverview count={4} units={units} limit={limit} delta={delta} onReview={()=>{}} canReview={canReview}/>);
describe('course workbench credit overview',()=>{
 it('exposes an accessible capped progress meter and candidate-only credit guidance',()=>{
  const html=render(12,20,8);expect(html).toContain('خلاصه انتخاب درس');expect(html).toMatch(/<progress[^>]*max="20"[^>]*value="12"/);expect(html).toContain('۸ واحد فاصله');expect(html).toContain('مجوز اخذ یا برنامه ثبت‌شده نیست');expect(html).toContain('مشاهده درس‌های منتخب');
 });
 it('does not present excess as an official violation and keeps meter within its range',()=>{
  const html=render(24,20,-4);expect(html).toContain('۴ واحد بیشتر از سقف فعلی');expect(html).toContain('data-over="true"');expect(html).toMatch(/<progress[^>]*max="20"[^>]*value="20"/);
 });
 it('does not invent a numeric comparison or show an unusable review action',()=>{
  const html=render(null,null,null,false);expect(html).not.toContain('<progress');expect(html).not.toContain('مشاهده درس‌های منتخب');expect(html).toContain('مقایسه عددی امکان‌پذیر نیست');
  expect(render(0,0,0)).not.toContain('<progress');
 });
});
