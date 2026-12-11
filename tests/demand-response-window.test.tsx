import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DemandResponseWindow } from '../src/components/DemandResponseWindow';

describe('student response window', () => {
  it('keeps normalized machine-readable start and end instants', () => {
    const html = renderToStaticMarkup(<DemandResponseWindow
      startsAt="2026-12-05T14:00:00+03:30" endsAt="2026-12-05T11:00:00Z"/>);
    expect(html).toContain('dateTime="2026-12-05T10:30:00.000Z"');
    expect(html).toContain('dateTime="2026-12-05T11:00:00.000Z"');
  });

  it('does not make up a deadline or render invalid time elements', () => {
    expect(renderToStaticMarkup(<DemandResponseWindow/>)).toContain('زمان پایان مشخصی ثبت نشده است.');
    for (const props of [{endsAt:'invalid'}, { startsAt:'2027-02-29T12:00:00Z' }, { endsAt:'2026-12-01T10:00' }, {startsAt:'2026-12-06T00:00:00Z',endsAt:'2026-12-05T00:00:00Z'}]) {
      const html = renderToStaticMarkup(<DemandResponseWindow {...props}/>);
      expect(html).toContain('زمان ثبت‌شده معتبر نیست.');
      expect(html).not.toContain('<time');
    }
  });
});
