import { create } from 'zustand';

export type Theme = 'dark' | 'light' | 'system';
export const THEME_STORAGE_KEY = 'mindsprite:theme';

function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light' || value === 'system';
}

export function readTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : 'dark';
  } catch {
    // Theme selection remains available when browser storage is blocked.
    return 'dark';
  }
}

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: readTheme(),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Persistence is optional for this UI preference.
    }
    set({ theme });
  },
}));
