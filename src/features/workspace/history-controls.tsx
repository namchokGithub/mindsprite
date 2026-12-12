import { useCallback, useEffect } from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { isShortcutBlocked } from './keyboard';
import { useFrameHistory } from './workspace-context';

const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iP(hone|ad)/.test(navigator.platform);
const modifier = isMac ? 'Meta' : 'Control';

/** Undo/Redo buttons plus Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z. */
export function HistoryControls({
  onMessage,
}: {
  onMessage: (message: string) => void;
}) {
  const { canUndo, canRedo, undoLabel, redoLabel, pending, undo, redo } =
    useFrameHistory();
  const run = useCallback(
    (redoing: boolean, label: string | null) => {
      if (!label) return;
      (redoing ? redo() : undo()).then(
        () => onMessage(`${redoing ? 'Redid' : 'Undid'} ${label}.`),
        (error: unknown) =>
          onMessage(
            `${redoing ? 'Redo' : 'Undo'} failed: ${error instanceof Error ? error.message : 'Try again.'}`,
          ),
      );
    },
    [undo, redo, onMessage],
  );
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'z' ||
        !(isMac ? event.metaKey : event.ctrlKey) ||
        event.altKey ||
        isShortcutBlocked(event)
      )
        return;
      event.preventDefault();
      if (!pending) run(event.shiftKey, event.shiftKey ? redoLabel : undoLabel);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [run, pending, undoLabel, redoLabel]);
  return (
    <div role="group" aria-label="History" className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={!canUndo || pending}
        aria-keyshortcuts={`${modifier}+Z`}
        title={undoLabel ? `Undo ${undoLabel}` : 'Nothing to undo'}
        onClick={() => run(false, undoLabel)}
      >
        <Undo2 aria-hidden="true" />
        Undo
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={!canRedo || pending}
        aria-keyshortcuts={`${modifier}+Shift+Z`}
        title={redoLabel ? `Redo ${redoLabel}` : 'Nothing to redo'}
        onClick={() => run(true, redoLabel)}
      >
        <Redo2 aria-hidden="true" />
        Redo
      </Button>
    </div>
  );
}
