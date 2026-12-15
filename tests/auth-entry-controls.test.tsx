import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {AuthProgress,AuthPasswordInput,AuthError,authFieldErrorProps} from '../src/components/AuthEntryControls';
import {createAuthSubmissionLock,normalizeAuthOtp} from '../src/utils/auth-entry-input';
describe('shared account-entry controls',()=>{
 it('normalizes only OTP digits, including Persian and Arabic input',()=>{
  expect(normalizeAuthOtp('۱۲۳۴۵۶')).toBe('123456');expect(normalizeAuthOtp('١٢٣٤٥٦')).toBe('123456');
  expect(normalizeAuthOtp('1 ۲-٣۴۵۶7')).toBe('123456');expect(normalizeAuthOtp('abc')).toBe('');
 });
 it('blocks duplicate submissions synchronously until the original finishes',()=>{
  const lock=createAuthSubmissionLock();expect(lock.pending).toBe(false);expect(lock.begin()).toBe(true);
  expect(lock.begin()).toBe(false);expect(lock.pending).toBe(true);lock.finish();expect(lock.begin()).toBe(true);lock.finish();
 });
 it('renders exactly one current step and masks passwords by default with native reveal control',()=>{
  const html=renderToStaticMarkup(<><AuthProgress steps={['اول','دوم','سوم']} current={1}/><label htmlFor="p">رمز عبور</label><AuthPasswordInput id="p" label="رمز عبور" autoComplete="current-password"/><AuthError message="خطای نمونه"/></>);
  expect(html.match(/aria-current="step"/g)).toHaveLength(1);expect(html).toContain('type="password"');
  expect(html).toContain('aria-label="نمایش رمز عبور"');expect(html).toContain('aria-pressed="false"');
  expect(html).toContain('aria-controls="p"');expect(html).toContain('role="alert"');
 });
 it('disables password and reveal during a pending mutation',()=>{
  const html=renderToStaticMarkup(<AuthPasswordInput id="p" label="رمز عبور" disabled/>);
  expect(html.match(/disabled=""/g)).toHaveLength(2);
 });
});

it('links only the locally invalid field to its existing error and never marks generic server failures as field errors',()=>{
 expect(authFieldErrorProps(null,'p')).toEqual({});
 expect(authFieldErrorProps('other','p')).toEqual({});
 const html=renderToStaticMarkup(<><AuthPasswordInput id="p" label="رمز عبور" {...authFieldErrorProps('p','p')}/><AuthError message="خطای نمونه"/></>);
 expect(html).toContain('aria-invalid="true"');
 expect(html).toContain('aria-describedby="auth-form-error"');
 expect(html).toContain('id="auth-form-error" role="alert"');
});
