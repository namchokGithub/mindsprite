import { useId, useMemo, useState, type ReactNode } from 'react';
import { gridRects, type GridError } from '@/core/sprite/grid';
import {
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { WorkspaceMessage } from '@/features/workspace/workspace-message';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { NumberInput } from '@/shared/components/ui/number-input';
import { Progress } from '@/shared/components/ui/progress';
import { cn } from '@/shared/lib/utils';
import { toGridSpec, type AutoParams, type GridParams } from './slicer-draft';
import { useRegionLabels, useSlicer, useSlicerDraft } from './slicer-store';

const GRID_ERRORS: Record<GridError, string> = {
  'invalid-image-size': 'This image has no usable size.',
  'invalid-count':
    'Rows and columns must be whole numbers of at least 1, with at most 4096 cells.',
  'invalid-cell-size':
    'Cell width and height must be whole numbers of at least 1 px.',
  'invalid-margin': 'Margin must be a whole number of 0 px or more.',
  'invalid-spacing': 'Spacing must be a whole number of 0 px or more.',
  'no-cells-fit': 'No cells fit. Reduce the margin, spacing or cell size.',
};

/** Fields each grid error points at, for aria-invalid. */
const GRID_ERROR_FIELDS: Record<GridError, (keyof GridParams)[]> = {
  'invalid-image-size': [],
  'invalid-count': ['rows', 'columns'],
  'invalid-cell-size': ['cellWidth', 'cellHeight'],
  'invalid-margin': ['margin'],
  'invalid-spacing': ['spacing'],
  'no-cells-fit': [
    'margin',
    'spacing',
    'rows',
    'columns',
    'cellWidth',
    'cellHeight',
  ],
};

const isWhole = (value: number, min: number, max = Infinity) =>
  Number.isInteger(value) && value >= min && value <= max;

function autoError({
  alphaThreshold,
  minArea,
  mergeDistance,
  backgroundTolerance,
}: AutoParams) {
  if (!isWhole(alphaThreshold, 0, 254))
    return 'Alpha threshold must be a whole number from 0 to 254.';
  if (!isWhole(minArea, 1))
    return 'Minimum area must be a whole number of at least 1.';
  if (!isWhole(backgroundTolerance ?? 0, 0, 255))
    return 'Background tolerance must be 0–255.';
  if (!isWhole(mergeDistance, 0))
    return 'Merge distance must be a whole number of 0 px or more.';
  return null;
}

function NumberField({
  label,
  value,
  min,
  max,
  unit,
  invalid = false,
  describedBy,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max?: number;
  unit?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
      <span>
        {label}
        {unit && <span className="sr-only"> ({unit})</span>}
      </span>
      <NumberInput
        inputMode="numeric"
        step={1}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? describedBy : undefined}
        disabled={disabled}
        className={cn('h-8 text-foreground', invalid && 'border-destructive')}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t p-4">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function GridSettings({ size }: { size: { width: number; height: number } }) {
  const slicer = useSlicer();
  const grid = useSlicerDraft((draft) => draft.grid);
  const regions = useSlicerDraft((draft) => draft.regions.length);
  const task = useSlicerDraft((draft) => draft.task.kind);
  const errorId = useId();
  const result = useMemo(() => gridRects(size, toGridSpec(grid)), [size, grid]);
  const invalid = new Set(result.ok ? [] : GRID_ERROR_FIELDS[result.error]);
  const disabled = task === 'applying';
  const field = (key: keyof GridParams, label: string, min: number) => (
    <NumberField
      label={label}
      unit={key === 'rows' || key === 'columns' ? undefined : 'pixels'}
      value={grid[key] as number}
      min={min}
      invalid={invalid.has(key)}
      describedBy={errorId}
      disabled={disabled}
      onChange={(value) => slicer.setGrid({ [key]: value })}
    />
  );
  return (
    <Section title="Grid">
      <div
        role="radiogroup"
        aria-label="Grid size by"
        className="grid grid-cols-2 gap-1"
      >
        {(
          [
            ['count', 'Rows & columns'],
            ['cell', 'Cell size'],
          ] as const
        ).map(([mode, label]) => (
          <Button
            key={mode}
            role="radio"
            aria-checked={grid.mode === mode}
            variant={grid.mode === mode ? 'outline' : 'ghost'}
            size="sm"
            disabled={disabled}
            onClick={() => slicer.setGrid({ mode })}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {grid.mode === 'count' ? (
          <>
            {field('rows', 'Rows', 1)}
            {field('columns', 'Columns', 1)}
          </>
        ) : (
          <>
            {field('cellWidth', 'Cell width', 1)}
            {field('cellHeight', 'Cell height', 1)}
          </>
        )}
        {field('margin', 'Margin', 0)}
        {field('spacing', 'Spacing', 0)}
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox
          checked={grid.skipEmpty}
          disabled={disabled}
          onCheckedChange={(checked) =>
            slicer.setGrid({ skipEmpty: checked === true })
          }
        />
        Skip empty frames
      </label>
      {result.ok ? (
        <p
          className="text-xs leading-5 text-muted-foreground"
          aria-live="polite"
        >
          {result.rows} × {result.columns} cells of {result.rects[0]!.width} ×{' '}
          {result.rects[0]!.height} px.
          {(result.remainder.width > 0 || result.remainder.height > 0) &&
            ` ${result.remainder.width} × ${result.remainder.height} px left over at the right and bottom edges.`}
          {grid.skipEmpty &&
            task !== 'checking' &&
            ` ${result.rects.length - regions} empty ${result.rects.length - regions === 1 ? 'cell' : 'cells'} skipped.`}
          {task === 'checking' && ' Checking for empty cells…'}
        </p>
      ) : (
        <p
          id={errorId}
          role="alert"
          className="text-xs leading-5 text-destructive"
        >
          {GRID_ERRORS[result.error]}
        </p>
      )}
    </Section>
  );
}

function AutoSettings() {
  const slicer = useSlicer();
  const auto = useSlicerDraft((draft) => draft.auto);
  const task = useSlicerDraft((draft) => draft.task);
  const errorId = useId();
  const error = autoError(auto);
  const busy = task.kind !== 'idle';
  return (
    <Section title="Auto detect">
      <p className="text-xs leading-5 text-muted-foreground">
        Finds sprites separated by transparent pixels.
      </p>
      <label className="flex cursor-pointer items-center gap-2 text-xs">
        <Checkbox
          checked={auto.solidBackground ?? false}
          disabled={busy}
          onCheckedChange={(checked) =>
            slicer.setAuto({ solidBackground: checked === true })
          }
        />
        Detect solid corner background
      </label>
      {auto.solidBackground && (
        <NumberField
          label="Background tolerance"
          value={auto.backgroundTolerance ?? 0}
          min={0}
          max={255}
          disabled={busy}
          onChange={(backgroundTolerance) =>
            slicer.setAuto({ backgroundTolerance })
          }
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Alpha threshold"
          value={auto.alphaThreshold}
          min={0}
          max={254}
          invalid={error?.startsWith('Alpha')}
          describedBy={errorId}
          disabled={busy}
          onChange={(alphaThreshold) => slicer.setAuto({ alphaThreshold })}
        />
        <NumberField
          label="Minimum area"
          unit="pixels"
          value={auto.minArea}
          min={1}
          invalid={error?.startsWith('Minimum')}
          describedBy={errorId}
          disabled={busy}
          onChange={(minArea) => slicer.setAuto({ minArea })}
        />
        <NumberField
          label="Merge distance"
          unit="pixels"
          value={auto.mergeDistance}
          min={0}
          invalid={error?.startsWith('Merge')}
          describedBy={errorId}
          disabled={busy}
          onChange={(mergeDistance) => slicer.setAuto({ mergeDistance })}
        />
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs leading-5 text-destructive"
        >
          {error}
        </p>
      )}
      {task.kind === 'detecting' ? (
        <div className="grid gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Progress
              className="min-w-0 flex-1"
              value={task.progress}
              max={1}
              aria-label="Detection progress"
            />
            <span className="font-mono">
              {Math.round(task.progress * 100)}%
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={slicer.cancel}>
            Cancel detection
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={busy || error !== null}
          onClick={() => void slicer.detect()}
        >
          Detect sprites
        </Button>
      )}
    </Section>
  );
}

function GuideSettings() {
  const slicer = useSlicer();
  const guides = useSlicerDraft((draft) => draft.guides);
  const busy = useSlicerDraft((draft) => draft.task.kind !== 'idle');
  return (
    <Section title="Slice guides">
      <p className="text-xs text-muted-foreground">
        Enter interior positions in pixels, separated by commas. Image edges are
        included automatically.
      </p>
      <label className="grid gap-1 text-xs">
        Vertical guides (X)
        <Input
          disabled={busy}
          value={guides.vertical}
          onChange={(e) => slicer.setGuides({ vertical: e.target.value })}
          placeholder="32, 64, 96"
        />
      </label>
      <label className="grid gap-1 text-xs">
        Horizontal guides (Y)
        <Input
          disabled={busy}
          value={guides.horizontal}
          onChange={(e) => slicer.setGuides({ horizontal: e.target.value })}
          placeholder="32, 64"
        />
      </label>
    </Section>
  );
}
function BatchSettings() {
  const { assets } = useWorkspace();
  const slicer = useSlicer();
  const method = useSlicerDraft((draft) => draft.method);
  const auto = useSlicerDraft((draft) => draft.auto);
  const task = useSlicerDraft((draft) => draft.task.kind);
  const busy = task !== 'idle';
  const [ids, setIds] = useState<string[]>([]);
  const targets = ids.filter((id) => assets.some((asset) => asset.id === id));
  if (method === 'manual') return null;
  return (
    <Section title="Batch slicing">
      <p className="text-xs text-muted-foreground">
        Apply these grid, guide or auto settings to chosen images in one undo
        step. All images must fit; at most 4096 frames.
      </p>
      <div className="grid max-h-40 gap-2 overflow-auto">
        {assets.map((asset) => (
          <label
            key={asset.id}
            className="flex cursor-pointer items-center gap-2 text-xs"
          >
            <Checkbox
              disabled={busy}
              checked={targets.includes(asset.id)}
              onCheckedChange={(checked) =>
                setIds(
                  checked === true
                    ? [...ids, asset.id]
                    : ids.filter((id) => id !== asset.id),
                )
              }
            />
            {asset.name}
          </label>
        ))}
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={
          busy ||
          !targets.length ||
          (method === 'auto' && autoError(auto) !== null)
        }
        onClick={() => void slicer.batchSlice(targets)}
      >
        Slice {targets.length} images
      </Button>
      {busy && task !== 'applying' && (
        <Button size="sm" variant="ghost" onClick={slicer.cancel}>
          Cancel batch preparation
        </Button>
      )}
    </Section>
  );
}

function ManualHelp() {
  return (
    <Section title="Manual">
      <p className="text-xs leading-6 text-muted-foreground">
        Drag on the canvas to draw a region, or hold Shift and drag to draw over
        existing regions. Click again on overlapping regions to cycle selection.
        Drag a selected region to move it, or use its handles to resize. With
        the canvas focused, Delete removes the selected region and Esc clears
        the selection.
      </p>
    </Section>
  );
}

export function SlicerInspector() {
  const { assets } = useWorkspace();
  const selectedId = useWorkspaceSession((state) => state.selectedId);
  const asset = assets.find((candidate) => candidate.id === selectedId);
  const method = useSlicerDraft((draft) => draft.method);
  const count = useSlicerDraft((draft) => draft.regions.length);
  const selected = useSlicerDraft((draft) =>
    draft.selected === null ? null : draft.regions[draft.selected],
  );
  const selectedIndex = useSlicerDraft((draft) => draft.selected);
  const labels = useRegionLabels();
  const notice = useSlicerDraft((draft) => draft.notice);
  const size = useMemo(
    () => (asset ? { width: asset.width, height: asset.height } : null),
    [asset],
  );
  if (!asset || !size)
    return (
      <WorkspaceMessage
        title="Choose a source image"
        description="Select an image in the Project Explorer to slice it into frames."
      />
    );
  return (
    <div className="pb-2">
      <div className="p-4">
        <h3 className="truncate text-sm font-medium" title={asset.name}>
          Slice {asset.name}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {asset.width} × {asset.height} px
        </p>
      </div>
      {method === 'grid' && <GridSettings size={size} />}
      {method === 'auto' && <AutoSettings />}
      {method === 'manual' && <ManualHelp />}
      {method === 'guides' && <GuideSettings />}
      <BatchSettings />
      <Section title="Preview">
        <p className="text-xs leading-5 text-muted-foreground">
          {count === 1 ? '1 region' : `${count} regions`} outlined on the
          canvas. Apply creates frames in reading order as one undo step.
        </p>
        {selected && selectedIndex !== null && (
          <p className="font-mono text-xs">
            Region {labels[selectedIndex]}: {selected.x}, {selected.y} ·{' '}
            {selected.width} × {selected.height} px
          </p>
        )}
      </Section>
      {notice && (
        // Announced by the toolbar, which stays visible when this panel is closed.
        <p
          className={cn(
            'mx-4 rounded bg-surface px-3 py-2 text-xs leading-5',
            notice.tone === 'error'
              ? 'text-destructive'
              : 'text-muted-foreground',
          )}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
