import { useState } from 'react';
import { toast } from 'sonner';
import { DEFAULT_EXPORT_SETTINGS } from '@/core/export/export-settings';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { NumberInput } from '@/shared/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { usePreferencesStore, type ShortcutAction } from './preferences-store';
const labels: Record<ShortcutAction, string> = {
  source: 'Source mode',
  slicer: 'Slicer mode',
  'image-editor': 'Image Editor mode',
  'frame-editor': 'Frame Editor mode',
  animation: 'Animation mode',
  export: 'Open Export Center',
  undo: 'Undo',
  redo: 'Redo',
};
export function PreferencesPanel() {
  const {
    shortcuts,
    setShortcut,
    resetShortcuts,
    exportDefaults,
    setExportDefaults,
    saved,
  } = usePreferencesStore();
  const [message, setMessage] = useState('');
  const exportDefaultsAtDefault =
    JSON.stringify(exportDefaults) === JSON.stringify(DEFAULT_EXPORT_SETTINGS);
  return (
    <>
      <section
        className="settings-section mt-6"
        aria-labelledby="export-preferences"
      >
        <h2 id="export-preferences">Default export preferences</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          New Export Center sessions use these defaults. You can save all
          settings from the Export Center.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div className="space-y-2 text-sm">
            <span className="block">Format</span>
            <Select
              value={exportDefaults.format}
              onValueChange={(format) => {
                if (
                  format === 'sheet' ||
                  format === 'png' ||
                  format === 'gif' ||
                  format === 'zip' ||
                  format === 'json' ||
                  format === 'webp' ||
                  format === 'apng' ||
                  format === 'animated-webp'
                )
                  setExportDefaults({ ...exportDefaults, format });
              }}
            >
              <SelectTrigger
                aria-label="Default export format"
                className="h-9 w-48"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sheet">PNG sprite sheet</SelectItem>
                <SelectItem value="png">PNG frame</SelectItem>
                <SelectItem value="gif">GIF animation</SelectItem>
                <SelectItem value="zip">ZIP frames</SelectItem>
                <SelectItem value="json">JSON metadata</SelectItem>
                <SelectItem value="webp">WebP frame</SelectItem>
                <SelectItem value="apng">APNG animation</SelectItem>
                <SelectItem value="animated-webp">Animated WebP</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="text-sm">
            Scale
            <NumberInput
              className="mt-2 w-32"
              min="0.125"
              max="8"
              step="0.125"
              value={exportDefaults.scale}
              onChange={(e) => {
                const scale = Number(e.target.value);
                if (scale >= 0.125 && scale <= 8)
                  setExportDefaults({ ...exportDefaults, scale });
              }}
            />
          </label>
          <Button
            variant="outline"
            disabled={exportDefaultsAtDefault}
            onClick={() => {
              setExportDefaults({ ...DEFAULT_EXPORT_SETTINGS });
              setMessage('Export defaults reset.');
              toast.success('Export defaults reset.');
            }}
          >
            Reset export defaults
          </Button>
        </div>
      </section>
      <section
        className="settings-section mt-6"
        aria-labelledby="shortcuts-heading"
      >
        <h2 id="shortcuts-heading">Keyboard shortcuts</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Focus a binding and press a letter or number, optionally with Ctrl/Cmd
          and Shift. Bindings are unique. Shortcuts pause while typing or using
          a dialog.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(Object.keys(labels) as ShortcutAction[]).map((action) => (
            <label
              key={action}
              className="flex items-center justify-between gap-3 text-sm"
            >
              {labels[action]}
              <Input
                className="w-36 font-mono"
                aria-label={`${labels[action]} shortcut`}
                value={shortcuts[action]}
                readOnly
                onKeyDown={(event) => {
                  if (
                    event.key === 'Tab' ||
                    event.key === 'Escape' ||
                    event.nativeEvent.isComposing ||
                    ['Control', 'Meta', 'Shift', 'Alt'].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  try {
                    setShortcut(
                      action,
                      `${event.ctrlKey || event.metaKey ? 'Mod+' : ''}${event.shiftKey ? 'Shift+' : ''}${event.key.toLowerCase()}`,
                    );
                    setMessage('Shortcut saved.');
                    toast.success('Shortcut saved.');
                  } catch (error) {
                    const text =
                      error instanceof Error
                        ? error.message
                        : 'Could not save shortcut.';
                    setMessage(text);
                    toast.error(text);
                  }
                }}
              />
            </label>
          ))}
        </div>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => {
            resetShortcuts();
            setMessage('Shortcuts reset.');
            toast.success('Shortcuts reset.');
          }}
        >
          Reset shortcuts
        </Button>
        <p className="mt-4 text-sm text-muted-foreground">
          Canvas: F fit · H pan · V select · +/- zoom · hold Space to pan. Frame
          strip: Ctrl/Cmd+A select all · Ctrl/Cmd+D duplicate · Delete remove.
          Animation: Space play/pause. Playground: WASD move · Shift run. These
          contextual controls stay fixed.
        </p>
        <p role="status" className="mt-3 text-sm">
          {message}
          {!saved &&
            ' Browser storage is blocked; preferences apply only for this session.'}
        </p>
      </section>
    </>
  );
}
