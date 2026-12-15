import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPashoCue, getPashoJourneyStage, getPashoDisplayedStage, getPashoJourneyCue, isPashoPreviewEnabled, pashoRoutes } from '../src/brand/pasho-state';
import { PashoPreviewFrame } from '../src/brand/PashoPreviewFrame';

describe('opt-in Pasho synthetic preview', () => {
  it('requires both explicit flags and a public preview route', () => {
    for (const route of pashoRoutes) {
      expect(isPashoPreviewEnabled('true', 'true', route)).toBe(true);
      expect(isPashoPreviewEnabled('true', undefined, route)).toBe(false);
      expect(isPashoPreviewEnabled(undefined, 'true', route)).toBe(false);
    }
    for (const route of ['/dashboard', '/admin', '/demo/admin', '/login', '/register', '/forgot-password', '/demo/student/private']) {
      expect(isPashoPreviewEnabled('true', 'true', route)).toBe(false);
    }
  });
  it('never mounts the student companion or reserved rail in management',()=>{
    const html=renderToStaticMarkup(<PashoPreviewFrame pathname="/demo/admin"><main>Management content</main></PashoPreviewFrame>);
    expect(html).toContain('Management content');expect(html).not.toContain('pasho-companion');expect(html).not.toContain('pasho-preview');
  });
  it('changes cue only for an explicitly opened help topic on the help route', () => {
    expect(getPashoCue('/help', 'registration').message).toContain('سامانهٔ رسمی');
    expect(getPashoCue('/help', 'demand').message).toContain('تضمین');
    expect(getPashoCue('/demo/student', 'registration')).toEqual(getPashoCue('/demo/student'));
    expect(getPashoCue('/demo/admin').mood).toBe('idle');
  });
  it('renders reserved content, an accessible status and opt-out controls', () => {
    const html = renderToStaticMarkup(<PashoPreviewFrame pathname="/help"><main>Preview content</main></PashoPreviewFrame>);
    expect(html).toContain('Preview content');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('پنهان کردن واچی');
    expect(html).toContain('توقف حرکت');
  });
});

describe('confirmed displayed journey stage',()=>{
  it('normalizes legacy selection and recognizes weekly review only in valid steps',()=>{
    expect([0,1,2,3,4,5,6].map(step=>getPashoJourneyStage(step,false))).toEqual(['profile','history','limits','courses','courses','groups','queue']);
    expect(getPashoJourneyStage(5,true)).toBe('week');
    expect(getPashoJourneyStage(6,true)).toBe('week');
    expect(getPashoJourneyStage(0,true)).toBe('profile');
    expect(getPashoJourneyStage(99,false)).toBeUndefined();
  });
  it('never applies student journey cues outside synthetic student route or claims enrollment',()=>{
    expect(getPashoJourneyCue('/demo/admin','queue')).toBeUndefined();
    expect(getPashoJourneyCue('/help','profile')).toBeUndefined();
    expect(getPashoJourneyCue('/demo/student','queue')?.message).toContain('ثبت رسمی هنوز');
    expect(getPashoJourneyCue('/demo/student','week')?.message).toContain('تأیید نبودن تداخل نیست');
    expect(getPashoJourneyCue('/demo/student','courses')?.mood).toBe('guide');
  });
});

 describe('visible workspace companion continuity',()=>{
  it('uses the real destination rather than the persisted journey step',()=>{
    for(const step of [0,1,2,3,4,5,6]){
      expect(getPashoDisplayedStage('passed',step,false,'courses')).toBe('history');
      expect(getPashoDisplayedStage('schedule',step,false,'courses')).toBe('week');
      for(const tab of ['recommendations','wishlist','demand','support'] as const){
        const stage=getPashoDisplayedStage(tab,step,false,'courses');
        expect(stage).toBe(tab);expect(getPashoJourneyCue('/demo/student',stage)?.message.length).toBeGreaterThan(10);
        expect(getPashoJourneyCue('/demo/admin',stage)).toBeUndefined();
      }
    }
    expect(getPashoDisplayedStage('offerings',0,false,'courses')).toBe('profile');
    expect(getPashoDisplayedStage('offerings',2,false,'courses')).toBe('limits');
    expect(getPashoDisplayedStage('offerings',6,false,'courses')).toBe('offerings');
  });
  it('distinguishes real course editing, preferences, queue and weekly review',()=>{
    expect(getPashoDisplayedStage('registration',0,false,'preferences')).toBe('registration');
    expect(getPashoDisplayedStage('registration',5,false,'courses')).toBe('courses');
    expect(getPashoDisplayedStage('registration',5,false,'preferences')).toBe('groups');
    expect(getPashoDisplayedStage('registration',6,false,'preferences')).toBe('queue');
    expect(getPashoDisplayedStage('registration',6,false,'preferences',true)).toBe('courses');
    expect(getPashoDisplayedStage('registration',6,true,'preferences')).toBe('week');
    expect(getPashoJourneyCue('/demo/student','demand')?.message).toContain('تضمین');
    expect(getPashoJourneyCue('/demo/student','support')?.message).toContain('محرمانه');
  });
});
