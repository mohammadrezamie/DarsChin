import {describe,it,expect} from 'vitest';
import {normalizeHelpSearch,matchesHelpSearch} from '../src/help/help-search';
describe('Persian public help search',()=>{
 it('normalizes Arabic/Persian variants and half-space without changing visible copy',()=>{
  expect(normalizeHelpSearch('  پيش‌نياز  كلاس  ۱۲۳ ')).toBe('پیش نیاز کلاس 123');
  expect(normalizeHelpSearch('١٢٣')).toBe('123');
  expect(matchesHelpSearch('پیشنیاز',['پیش‌نیاز درس'])).toBe(true);
 });
 it('supports multiple words across fields and empty search',()=>{
  expect(matchesHelpSearch('کد تداخل',['کد درس','بررسی تداخل'])).toBe(true);
  expect(matchesHelpSearch('کد ناموجود',['کد درس','بررسی تداخل'])).toBe(false);
  expect(matchesHelpSearch(' ',[])).toBe(true);
 });
 it('treats metacharacters as literal text',()=>{
  expect(matchesHelpSearch('[.*',['پیش نیاز'])).toBe(false);
 });
});
