import { describe, expect, it } from 'vitest';
import { catalogSearchKey } from '../src/utils/catalog-search';

describe('student catalog search matching', () => {
  it('matches Persian course or instructor names typed with Arabic yeh/kaf and a plain space', () => {
    expect(catalogSearchKey('  برنامه نويسي كاربردي  ')).toBe(catalogSearchKey('برنامه‌نویسی کاربردی'));
    expect(catalogSearchKey('كياني')).toBe(catalogSearchKey('کیانی'));
  });

  it('matches Persian and Arabic-Indic digit input against a published course code', () => {
    expect(catalogSearchKey(' ۴۴۰۱۲۳ ')).toBe('440123');
    expect(catalogSearchKey('٤٤٠١٢٣')).toBe('440123');
  });

  it('does not erase separators, leading zeros, or meaningful distinguishing letters', () => {
    expect(catalogSearchKey('  CS-۰۰۱ ')).toBe('cs-001');
    expect(catalogSearchKey('440-123')).not.toBe(catalogSearchKey('440123'));
    expect(catalogSearchKey('کیانی')).not.toBe(catalogSearchKey('قناتی'));
    expect(catalogSearchKey(' \u200c  ')).toBe('');
  });
});
