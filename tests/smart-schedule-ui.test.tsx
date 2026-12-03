import { describe, expect, it } from 'vitest';
import { smartScheduleEmptyMessage } from '../src/components/SmartScheduleBuilder';

describe('student smart scheduler empty-result guidance', () => {
  it('only suggests increasing the attendance cap while there is room to increase it', () => {
    for (const days of [2, 3, 4] as const) {
      expect(smartScheduleEmptyMessage(days, false)).toContain('سقف روز حضور را افزایش بده');
    }
    const atMaximum = smartScheduleEmptyMessage(5, false);
    expect(atMaximum).not.toContain('سقف روز حضور را افزایش بده');
    expect(atMaximum).toContain('گروه‌های جایگزین یا فهرست درس‌ها');
  });

  it('distinguishes a truncated search from an exhausted current search', () => {
    const truncated = smartScheduleEmptyMessage(5, true);
    expect(truncated).toContain('ممکن است گزینه‌های دیگری وجود داشته باشد');
    expect(truncated).not.toContain('سقف روز حضور را افزایش بده');
    expect(smartScheduleEmptyMessage(5, false)).toContain('با گروه‌های موجود و سقف انتخاب‌شده');
  });
});
