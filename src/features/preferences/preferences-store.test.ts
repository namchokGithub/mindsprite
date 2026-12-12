import { afterEach, expect, it } from 'vitest';
import {
  DEFAULT_SHORTCUTS,
  matchesShortcut,
  PREFERENCES_KEY,
  readPreferences,
  usePreferencesStore,
} from './preferences-store';
import { DEFAULT_EXPORT_SETTINGS } from '../../core/export/export-settings';
afterEach(() => {
  localStorage.clear();
  usePreferencesStore.setState({
    shortcuts: { ...DEFAULT_SHORTCUTS },
    exportDefaults: { ...DEFAULT_EXPORT_SETTINGS },
  });
});
it('validates saved preferences, persists unique bindings, and matches exact modifiers', () => {
  const store = usePreferencesStore.getState();
  store.setShortcut('animation', '9');
  expect(readPreferences().shortcuts.animation).toBe('9');
  expect(() => store.setShortcut('slicer', '9')).toThrow('already assigned');
  expect(() => store.setShortcut('animation', 'Mod+r')).toThrow('reserved');
  expect(() => store.setShortcut('animation', 'Shift+h')).toThrow('reserved');
  expect(
    matchesShortcut(
      new KeyboardEvent('keydown', { key: 'E', ctrlKey: true, shiftKey: true }),
      'Mod+Shift+e',
    ),
  ).toBe(true);
  expect(
    matchesShortcut(
      new KeyboardEvent('keydown', { key: 'e', ctrlKey: true }),
      'Mod+Shift+e',
    ),
  ).toBe(false);
  localStorage.setItem(
    PREFERENCES_KEY,
    JSON.stringify({ shortcuts: { ...DEFAULT_SHORTCUTS, animation: '1' } }),
  );
  expect(readPreferences().shortcuts).toEqual(DEFAULT_SHORTCUTS);
  localStorage.setItem(
    PREFERENCES_KEY,
    JSON.stringify({ exportDefaults: { scale: Infinity } }),
  );
  expect(readPreferences().exportDefaults.scale).toBe(1);
});
