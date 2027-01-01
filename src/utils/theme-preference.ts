/** Public presentation preferences only. Never store account or academic data here. */
export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'darschyn_theme_mode';
export const THEME_MEDIA_QUERY = '(prefers-color-scheme: dark)';

export function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  return mode === 'dark' || (mode === 'system' && prefersDark) ? 'dark' : 'light';
}

export function readThemePreference(storage: Pick<Storage, 'getItem'>): ThemeMode {
  try {
    return normalizeThemeMode(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}
