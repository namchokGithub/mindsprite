import { Monitor, Moon, Sun } from 'lucide-react';
import { useThemeStore } from '@/app/providers/theme-store';
import { Button } from '@/shared/components/ui/button';

import { PreferencesPanel } from '@/features/preferences/preferences-panel';
import { OfflineSettings } from '@/features/offline/offline';

const themes = [
  {
    value: 'dark',
    label: 'Dark',
    icon: Moon,
    detail: 'A quiet backdrop for your work.',
  },
  {
    value: 'light',
    label: 'Light',
    icon: Sun,
    detail: 'A bright, clear workspace.',
  },
  {
    value: 'system',
    label: 'System',
    icon: Monitor,
    detail: 'Follow your device appearance.',
  },
] as const;

export function SettingsPage() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  return (
    <div className="page-container">
      <div className="page-heading">
        <h1>Settings</h1>
        <p>Make room for the way you work.</p>
      </div>
      <section className="settings-section" aria-labelledby="theme-heading">
        <h2 id="theme-heading">Workspace theme</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a theme. Your preference is saved in this browser when storage
          is available.
        </p>
        <div
          className="theme-options"
          role="group"
          aria-label="Workspace theme"
        >
          {themes.map(({ value, label, icon: Icon, detail }) => (
            <Button
              key={value}
              variant="outline"
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              className="theme-option h-auto min-h-28 items-start gap-3 p-5 text-left whitespace-normal sm:min-h-36"
            >
              <Icon size={22} aria-hidden="true" />
              <span className="font-medium">{label}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {detail}
              </span>
            </Button>
          ))}
        </div>
        <p className="mt-5 text-xs text-muted-foreground" role="status">
          Current preference: {theme}
        </p>
      </section>
      <PreferencesPanel />
      <OfflineSettings />
    </div>
  );
}
