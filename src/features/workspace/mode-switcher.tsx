import {
  matchesShortcut,
  usePreferencesStore,
} from '@/features/preferences/preferences-store';
import { useEffect } from 'react';
import { Button } from '@/shared/components/ui/button';
import { EDITOR_MODES } from './editor-modes';
import { isShortcutBlocked } from './keyboard';
import { useWorkspaceSession } from './workspace-context';

export function ModeSwitcher() {
  const shortcuts = usePreferencesStore((state) => state.shortcuts);
  const mode = useWorkspaceSession((state) => state.mode);
  const setMode = useWorkspaceSession((state) => state.setMode);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isShortcutBlocked(event)) return;
      const next = EDITOR_MODES.find((item) =>
        matchesShortcut(event, shortcuts[item.id]),
      );
      if (!next) return;
      event.preventDefault();
      setMode(next.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setMode, shortcuts]);
  return (
    <div
      role="group"
      aria-label="Editor mode"
      className="flex items-center gap-1 rounded-md border bg-background p-0.5"
    >
      {EDITOR_MODES.map(({ id, label, icon: Icon }) => (
        <Button
          key={id}
          variant={mode === id ? 'outline' : 'ghost'}
          size="sm"
          aria-pressed={mode === id}
          aria-label={label}
          aria-keyshortcuts={shortcuts[id].replace('Mod', 'Control')}
          title={`${label} (${shortcuts[id]})`}
          onClick={() => setMode(id)}
        >
          <Icon aria-hidden="true" />
          <span className="hidden xl:inline">{label}</span>
        </Button>
      ))}
    </div>
  );
}
