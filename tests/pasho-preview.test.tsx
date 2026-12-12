import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPashoCue, isPashoPreviewEnabled, pashoRoutes } from '../src/brand/pasho-state';
import { PashoPreviewFrame } from '../src/brand/PashoPreviewFrame';

describe('opt-in Pasho synthetic preview', () => {
  it('requires both explicit flags and a public preview route', () => {
    for (const route of pashoRoutes) {
      expect(isPashoPreviewEnabled('true', 'true', route)).toBe(true);
      expect(isPashoPreviewEnabled('true', undefined, route)).toBe(false);
      expect(isPashoPreviewEnabled(undefined, 'true', route)).toBe(false);
    }
    for (const route of ['/dashboard', '/admin', '/login', '/register', '/forgot-password', '/demo/student/private']) {
      expect(isPashoPreviewEnabled('true', 'true', route)).toBe(false);
    }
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
    expect(html).toContain('پنهان کردن پاشو');
    expect(html).toContain('توقف حرکت');
  });
});
