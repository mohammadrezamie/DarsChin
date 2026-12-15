import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { normalizeThemeMode, readThemePreference, resolveTheme, THEME_STORAGE_KEY, THEME_MEDIA_QUERY } from '../src/utils/theme-preference';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!bootstrap) throw new Error('First-paint theme script missing');

function firstPaint(saved: unknown, prefersDark: boolean, storageBlocked = false, mediaAvailable = true) {
  let dark = false;
  let meta = '';
  const style = { colorScheme: '' };
  runInNewContext(bootstrap!, {
    localStorage: { getItem: (key: string) => {
      expect(key).toBe(THEME_STORAGE_KEY);
      if (storageBlocked) throw Error('Storage disabled');
      return saved;
    }},
    window: mediaAvailable ? { matchMedia: (query: string) => {
      expect(query).toBe(THEME_MEDIA_QUERY);
      return { matches: prefersDark };
    }} : {},
    document: {
      documentElement: { style, classList: { toggle: (name: string, value: boolean) => {
        expect(name).toBe('dark'); dark = value;
      }}},
      querySelector: () => ({ setAttribute: (name: string, value: string) => {
        expect(name).toBe('content'); meta = value;
      }}),
    },
  });
  return { dark, scheme: style.colorScheme, meta };
}

describe('first-paint and hydrated theme parity', () => {
  for (const saved of ['light', 'dark', 'system', null, '', 'sepia', 'DARK']) {
    for (const prefersDark of [false, true]) {
      it('resolves ' + String(saved) + ' with OS dark=' + prefersDark, () => {
        const mode = normalizeThemeMode(saved);
        const resolved = resolveTheme(mode, prefersDark);
        expect(firstPaint(saved, prefersDark)).toEqual({
          dark: resolved === 'dark', scheme: resolved,
          meta: resolved === 'dark' ? '#171c24' : '#f5f7fa',
        });
        expect(readThemePreference({getItem: () => saved})).toBe(mode);
      });
    }
  }
  it('handles inaccessible storage without an incorrect light flash', () => {
    expect(readThemePreference({getItem: () => { throw Error('blocked'); }})).toBe('system');
    expect(firstPaint('light', true, true)).toEqual({dark:true,scheme:'dark',meta:'#171c24'});
  });
  it('works without media queries and preserves explicit dark mode', () => {
    expect(firstPaint(null, true, false, false).scheme).toBe('light');
    expect(firstPaint('dark', false, false, false).scheme).toBe('dark');
  });
});
