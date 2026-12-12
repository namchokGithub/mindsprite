import { create } from 'zustand';
import {
  DEFAULT_EXPORT_SETTINGS,
  validateSettings,
  type ExportSettings,
} from '../../core/export/export-settings';

export const DEFAULT_SHORTCUTS = {
  source: '1',
  slicer: '2',
  'image-editor': '3',
  'frame-editor': '4',
  animation: '5',
  export: 'Mod+Shift+e',
  undo: 'Mod+z',
  redo: 'Mod+Shift+z',
} as const;
export type ShortcutAction = keyof typeof DEFAULT_SHORTCUTS;
export type Shortcuts = Record<ShortcutAction, string>;
export const PREFERENCES_KEY = 'mindsprite:preferences:v1';
const reserved = /^Mod\+(Shift\+)?(r|w|t|n|q|l|p|s|o|f|a|d)$/;
const contextual = new Set(['f', 'h', 'v']);
export function validBinding(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^(Mod\+)?(Shift\+)?[a-z0-9]$/.test(value) &&
    !reserved.test(value) &&
    !contextual.has(value.replace(/^Shift\+/, ''))
  );
}
export function readPreferences(): {
  shortcuts: Shortcuts;
  exportDefaults: ExportSettings;
} {
  const defaults: { shortcuts: Shortcuts; exportDefaults: ExportSettings } = {
    shortcuts: { ...DEFAULT_SHORTCUTS },
    exportDefaults: { ...DEFAULT_EXPORT_SETTINGS },
  };
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem(PREFERENCES_KEY) ?? 'null',
    );
    if (!raw || typeof raw !== 'object') return defaults;
    if (
      'exportDefaults' in raw &&
      raw.exportDefaults &&
      typeof raw.exportDefaults === 'object'
    ) {
      const candidate = { ...DEFAULT_EXPORT_SETTINGS, ...raw.exportDefaults };
      validateSettings(candidate);
      defaults.exportDefaults = candidate;
    }
    if (
      'shortcuts' in raw &&
      raw.shortcuts &&
      typeof raw.shortcuts === 'object'
    ) {
      const candidate = raw.shortcuts;
      const values = Object.keys(DEFAULT_SHORTCUTS).map(
        (key) => Reflect.get(candidate, key) as unknown,
      );
      if (values.every(validBinding) && new Set(values).size === values.length)
        defaults.shortcuts = Object.fromEntries(
          Object.keys(DEFAULT_SHORTCUTS).map((key, i) => [key, values[i]]),
        ) as Shortcuts;
    }
  } catch {
    /* Blocked or invalid preferences use safe defaults. */
  }
  return defaults;
}
export function matchesShortcut(
  event: Pick<
    KeyboardEvent,
    'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'
  >,
  binding: string,
): boolean {
  return (
    !event.altKey &&
    Boolean(event.metaKey || event.ctrlKey) === binding.includes('Mod+') &&
    event.shiftKey === binding.includes('Shift+') &&
    event.key.toLowerCase() === binding.split('+').at(-1)
  );
}
interface Preferences {
  shortcuts: Shortcuts;
  exportDefaults: ExportSettings;
  saved: boolean;
  setShortcut: (action: ShortcutAction, binding: string) => void;
  resetShortcuts: () => void;
  setExportDefaults: (settings: ExportSettings) => void;
}
export const usePreferencesStore = create<Preferences>((set, get) => {
  const persist = (
    patch: Partial<Pick<Preferences, 'shortcuts' | 'exportDefaults'>>,
  ) => {
    const data = {
      shortcuts: get().shortcuts,
      exportDefaults: get().exportDefaults,
      ...patch,
    };
    let saved = true;
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(data));
    } catch {
      saved = false;
    }
    set({ ...patch, saved });
  };
  return {
    ...readPreferences(),
    saved: true,
    setShortcut: (action, binding) => {
      if (!validBinding(binding))
        throw new Error(
          'Use a letter or number, optionally with Ctrl/Cmd and Shift. Browser shortcuts are reserved.',
        );
      if (
        Object.entries(get().shortcuts).some(
          ([key, value]) => key !== action && value === binding,
        )
      )
        throw new Error('This shortcut is already assigned.');
      persist({ shortcuts: { ...get().shortcuts, [action]: binding } });
    },
    resetShortcuts: () => persist({ shortcuts: { ...DEFAULT_SHORTCUTS } }),
    setExportDefaults: (settings) => {
      validateSettings(settings);
      persist({ exportDefaults: { ...settings } });
    },
  };
});
