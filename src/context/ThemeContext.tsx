// ============================================================================
// DARSCHYN (درس‌چین) - Theme Context (Light / Dark / System)
// ============================================================================

import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { normalizeThemeMode, readThemePreference, resolveTheme, THEME_MEDIA_QUERY, THEME_STORAGE_KEY, type ThemeMode } from '../utils/theme-preference';

export type { ThemeMode } from '../utils/theme-preference';

interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  isDark: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'system',
  resolvedTheme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try { return readThemePreference(window.localStorage); }
    catch { return 'system'; }
  });
  const [prefersDark, setPrefersDark] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.(THEME_MEDIA_QUERY).matches),
  );
  const resolvedTheme = resolveTheme(theme, prefersDark);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.(THEME_MEDIA_QUERY);
    if (!mediaQuery) return;
    const syncSystem = () => setPrefersDark(mediaQuery.matches);
    syncSystem();
    mediaQuery.addEventListener('change', syncSystem);
    return () => mediaQuery.removeEventListener('change', syncSystem);
  }, []);

  useEffect(() => {
    const syncPreference = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      try {
        if (event.storageArea !== window.localStorage) return;
        // Read the latest value, not a possibly delayed event payload.
        setThemeState(readThemePreference(window.localStorage));
      } catch { /* Local preference continues to work without storage. */ }
    };
    window.addEventListener('storage', syncPreference);
    return () => window.removeEventListener('storage', syncPreference);
  }, []);

  // Apply the resolved mode before paint, including native form and scrollbar colors.
  useLayoutEffect(() => {
    const isDark = resolvedTheme === 'dark';
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = resolvedTheme;
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', isDark ? '#171c24' : '#f5f7fa');
  }, [resolvedTheme]);

  const setTheme = (newTheme: ThemeMode) => {
    const mode = normalizeThemeMode(newTheme);
    setThemeState(mode);
    try { window.localStorage.setItem(THEME_STORAGE_KEY, mode); }
    catch { /* Browser storage blocked; theme still changes for this session. */ }
  };

  const toggleTheme = () => {
    const nextMode: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextMode);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        isDark: resolvedTheme === 'dark',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
