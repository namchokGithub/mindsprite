import { useEffect } from 'react';
import { Check } from 'lucide-react';
import { useWorkspaceSession } from '@/features/workspace/workspace-context';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { SlicerMethod } from './slicer-draft';
import { useSlicer, useSlicerDraft } from './slicer-store';

export { SlicerInspector as Inspector } from './slicer-inspector';
export { SlicerOverlay as CanvasOverlay } from './slicer-overlay';

const METHODS: { id: SlicerMethod; label: string }[] = [
  { id: 'grid', label: 'Grid' },
  { id: 'auto', label: 'Auto' },
  { id: 'manual', label: 'Manual' },
  { id: 'guides', label: 'Guides' },
];

export function Toolbar() {
  const slicer = useSlicer();
  const hasSource = useWorkspaceSession((state) => state.selectedId !== null);
  const method = useSlicerDraft((draft) => draft.method);
  const count = useSlicerDraft((draft) => draft.regions.length);
  const task = useSlicerDraft((draft) => draft.task.kind);
  const notice = useSlicerDraft((draft) => draft.notice);
  // Leaving Slicer mode unmounts the toolbar; free any decoded pixels.
  useEffect(() => () => slicer.suspend(), [slicer]);
  const status =
    task === 'applying'
      ? 'Creating frames…'
      : (notice?.text ?? (count === 1 ? '1 region' : `${count} regions`));
  return (
    <div className="flex min-w-0 items-center gap-1 border-l pl-2">
      <div role="group" aria-label="Slice method" className="flex gap-1">
        {METHODS.map(({ id, label }) => (
          <Button
            key={id}
            variant={method === id ? 'outline' : 'ghost'}
            size="sm"
            aria-pressed={method === id}
            disabled={!hasSource || task === 'applying'}
            onClick={() => slicer.setMethod(id)}
          >
            {label}
          </Button>
        ))}
      </div>
      <span
        role="status"
        title={status}
        className={cn(
          'max-w-56 truncate px-2 text-xs',
          notice?.tone === 'error'
            ? 'text-destructive'
            : 'text-muted-foreground',
        )}
      >
        {hasSource ? status : ''}
      </span>
      <Button
        size="sm"
        disabled={!hasSource || count === 0 || task !== 'idle'}
        onClick={() => void slicer.apply()}
      >
        <Check aria-hidden="true" />
        Apply
      </Button>
    </div>
  );
}
