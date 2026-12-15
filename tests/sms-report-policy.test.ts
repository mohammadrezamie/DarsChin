import {describe,it,expect} from 'vitest';
import {createReportAdmission,validReportBatch,withinReportWindow,reportRecentlyChecked,validDeliveryStatus,REPORT_WINDOW_MS} from '../server/sms/report-policy';
const account='a'.repeat(64),other='b'.repeat(64),now=1000000000;
describe('shared provider report policy',()=>{
 it('requires canonical positive safe provider IDs and finite integer status values',()=>{
  for(const bad of [0,42,'0','01','-1','1e3','1234567890123456',' 42',''])expect(validReportBatch(bad)).toBe(false);
  expect(validReportBatch('999999999999999')).toBe(true);
  for(const bad of [1.5,NaN,Infinity,'1',Number.MAX_SAFE_INTEGER+1])expect(validDeliveryStatus(bad)).toBe(false);
  expect(validDeliveryStatus(0)).toBe(true);
 });
 it('fails closed at expiry, future timestamps and malformed persisted cooldowns',()=>{
  expect(withinReportWindow(now,now)).toBe(true);
  expect(withinReportWindow(now-REPORT_WINDOW_MS,now)).toBe(false);
  expect(withinReportWindow(NaN,now)).toBe(false);
  expect(withinReportWindow(now+1,now)).toBe(false);
  expect(reportRecentlyChecked('invalid',now)).toBe(true);
  expect(reportRecentlyChecked(new Date(now+1000).toISOString(),now)).toBe(true);
  expect(reportRecentlyChecked(new Date(now-60000).toISOString(),now)).toBe(false);
 });
 it('shares two active slots across accounts, keys cooldown by provider account and batch, and tolerates repeated release',()=>{
  const admit=createReportAdmission();
  const first=admit(account,'42',now)!;expect(first).toBeTypeOf('function');
  expect(admit(account,'42',now)).toBeNull();
  const second=admit(other,'42',now)!;expect(second).toBeTypeOf('function');
  expect(admit(account,'43',now)).toBeNull();
  first();first();expect(admit(account,'42',now+59999)).toBeNull();
  const third=admit(account,'43',now)!;expect(third).toBeTypeOf('function');third();second();
  expect(admit(account,'42',now+60000)).toBeTypeOf('function');
 });
 it('bounds failed and successful admission attempts to 100 per minute without storing user data',()=>{
  const admit=createReportAdmission();
  for(let i=1;i<=100;i++){const release=admit(account,String(i),now);expect(release).not.toBeNull();release!();}
  expect(admit(account,'101',now)).toBeNull();
  expect(admit(account,'101',now+60000)).toBeTypeOf('function');
 });
});
