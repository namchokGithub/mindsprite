import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readTheme, THEME_STORAGE_KEY, useThemeStore } from './theme-store';

beforeEach(() => {
  localStorage.clear();
  useThemeStore.setState({ theme: 'dark' });
});
afterEach(() => vi.restoreAllMocks());

describe('theme preference', () => {
  it('defaults to dark for missing or invalid saved values', () => {
    expect(readTheme()).toBe('dark');
    localStorage.setItem(THEME_STORAGE_KEY, 'unexpected');
    expect(readTheme()).toBe('dark');
  });

  it.each(['dark', 'light', 'system'] as const)(
    'persists and restores %s',
    (theme) => {
      useThemeStore.getState().setTheme(theme);
      expect(useThemeStore.getState().theme).toBe(theme);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(theme);
      expect(readTheme()).toBe(theme);
    },
  );

  it('keeps theme selection working when persistence is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(readTheme()).toBe('dark');
    expect(() => useThemeStore.getState().setTheme('light')).not.toThrow();
    expect(useThemeStore.getState().theme).toBe('light');
  });
});
