import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Lock, Pipette, Unlock } from 'lucide-react';
import {
  editedSize,
  validateFrameEdit,
  type FrameEditIssue,
} from '@/core/image/frame-edit';
import type { Frame, FrameEdit } from '@/core/models/frame';
import { measureFrames } from '@/features/frame-editor/measure';
import {
  usePixelJobs,
  useFrameCommands,
} from '@/features/workspace/workspace-context';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  describeEdit,
  fromHex,
  isIdentityEdit,
  toHex,
  type EditKind,
  type EditOf,
} from './edit-draft';
import { useDraft, useEditor, useEditorDispatch } from './editor-store';

const KINDS: { kind: EditKind; label: string }[] = [
  { kind: 'crop', label: 'Crop' },
  { kind: 'resize', label: 'Resize' },
  { kind: 'rotate', label: 'Rotate' },
  { kind: 'flip', label: 'Flip' },
  { kind: 'remove-background', label: 'Background' },
  { kind: 'erase', label: 'Eraser' },
  { kind: 'restore', label: 'Restore' },
];

const COLOR_SOURCE = {
  default: 'Default color',
  corner: 'From the top-left pixel',
  picked: 'Picked color',
};

/** Draft controls, apply actions and the edit stack for the active frame. */
export function EditInspector({
  frame,
  index,
  selected,
}: {
  frame: Frame;
  index: number;
  /** Selected frames in strip order with their strip numbers. */
  selected: { frame: Frame; index: number }[];
}) {
  const commands = useFrameCommands();
  const pixels = usePixelJobs();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const dispatch = useEditorDispatch();
  const { state, size, ready, edit, issues, identity } = useDraft(frame);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(true);
    setMessage(`${label}…`);
    try {
      await work();
      setMessage(`${label} done.`);
    } catch (error) {
      setMessage(
        `${label} failed: ${error instanceof Error ? error.message : 'Try again.'}`,
      );
    } finally {
      setBusy(false);
    }
  };
  const append = (targets: Frame[]) => {
    const label =
      targets.length > 1
        ? `${describeEdit(edit)} on ${targets.length} frames`
        : describeEdit(edit);
    return run(label, () =>
      commands.update(
        targets.map((target) => ({
          id: target.id,
          edits: [...target.edits, edit],
        })),
        label,
      ),
    );
  };

  const trim = (targets: Frame[]) =>
    run('Trim transparent pixels', async () => {
      controller.current?.abort();
      const task = new AbortController();
      controller.current = task;
      const measured = await measureFrames(pixels, targets, task.signal);
      if (task.signal.aborted) return;
      const patches = measured.flatMap((item, i) => {
        const bounds = item.bounds;
        const target = targets[i]!;
        if (
          !bounds ||
          (bounds.x === 0 &&
            bounds.y === 0 &&
            bounds.width === item.width &&
            bounds.height === item.height)
        )
          return [];
        return [
          {
            id: target.id,
            edits: [...target.edits, { type: 'crop' as const, rect: bounds }],
            placement: target.placement
              ? {
                  ...target.placement,
                  offsetX: target.placement.offsetX + bounds.x,
                  offsetY: target.placement.offsetY + bounds.y,
                }
              : null,
          },
        ];
      });
      if (patches.length)
        await commands.update(patches, 'Trim transparent pixels');
    });

  const blocked = selected.filter(
    ({ frame: target }) =>
      validateFrameEdit(edit, editedSize(target.sourceRect, target.edits))
        .length > 0,
  );
  const changed = selected.filter(
    ({ frame: target }) =>
      !isIdentityEdit(edit, editedSize(target.sourceRect, target.edits)),
  );
  const canApply = ready && !busy && issues.length === 0 && !identity;
  const canApplyAll =
    ready && !busy && blocked.length === 0 && changed.length > 0;

  return (
    <div className="grid gap-5 p-4 text-sm">
      <div>
        <h3 className="text-xs font-medium text-muted-foreground">
          Frame {index + 1}
        </h3>
        <p className="mt-1 font-mono text-xs">
          {size.width} × {size.height} px · {frame.edits.length}{' '}
          {frame.edits.length === 1 ? 'edit' : 'edits'}
        </p>
      </div>

      <div role="group" aria-label="Edit tool" className="flex flex-wrap gap-1">
        {KINDS.map(({ kind, label }) => (
          <Button
            key={kind}
            size="sm"
            variant={state.kind === kind ? 'outline' : 'ghost'}
            aria-pressed={state.kind === kind}
            onClick={() => dispatch({ type: 'choose', kind })}
          >
            {label}
          </Button>
        ))}
      </div>

      <EditControls edit={edit} issues={issues} />
      <div className="grid gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !ready}
          onClick={() => void trim([frame])}
        >
          Trim transparent pixels
        </Button>
        {selected.length > 1 && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !ready}
            onClick={() => void trim(selected.map((item) => item.frame))}
          >
            Trim {selected.length} selected frames
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          Trim keeps fully transparent frames unchanged.
        </p>
      </div>

      <p className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
        {state.preview.status === 'rendering'
          ? `Rendering preview… ${Math.round(state.preview.progress * 100)}%`
          : state.preview.status === 'failed'
            ? `Preview failed: ${state.preview.message}`
            : identity
              ? 'No change to apply yet.'
              : ''}
      </p>

      <div className="grid gap-2">
        <Button disabled={!canApply} onClick={() => void append([frame])}>
          Apply to frame {index + 1}
        </Button>
        {selected.length > 1 && (
          <Button
            variant="outline"
            disabled={!canApplyAll}
            onClick={() => void append(changed.map((item) => item.frame))}
          >
            Apply to {selected.length} selected frames
          </Button>
        )}
        {selected.length > 1 && blocked.length > 0 && (
          <p className="text-xs text-destructive">
            Does not fit frame
            {blocked.length > 1 ? 's' : ''}{' '}
            {blocked.map((item) => item.index + 1).join(', ')}.
          </p>
        )}
      </div>

      <section aria-label="Applied edits" className="grid gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">
          Applied edits
        </h3>
        {frame.edits.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Original pixels. Edits never change the source image.
          </p>
        ) : (
          <ol className="grid list-decimal gap-1 pl-5 text-xs">
            {frame.edits.map((item, position) => (
              <li key={position}>{describeEdit(item)}</li>
            ))}
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy || frame.edits.length === 0}
            onClick={() =>
              void run('Remove last edit', () =>
                commands.update(
                  [{ id: frame.id, edits: frame.edits.slice(0, -1) }],
                  'Remove last edit',
                ),
              )
            }
          >
            Remove last edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || frame.edits.length === 0}
            onClick={() =>
              void run('Reset edits', () =>
                commands.update([{ id: frame.id, edits: [] }], 'Reset edits'),
              )
            }
          >
            Reset edits
          </Button>
        </div>
      </section>

      <p role="status" className="min-h-5 text-xs text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

function EditControls({
  edit,
  issues,
}: {
  edit: FrameEdit;
  issues: FrameEditIssue[];
}) {
  switch (edit.type) {
    case 'erase':
    case 'restore':
    case 'crop':
      return <CropControls edit={edit} issues={issues} />;
    case 'resize':
      return <ResizeControls edit={edit} issues={issues} />;
    case 'rotate':
      return <RotateControls edit={edit} />;
    case 'flip':
      return <FlipControls edit={edit} />;
    case 'remove-background':
      return <BackgroundControls edit={edit} issues={issues} />;
  }
}

function Issues({ issues }: { issues: FrameEditIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul role="alert" className="grid gap-1 text-xs text-destructive">
      {issues.map((issue, position) => (
        <li key={position}>{issue.message}</li>
      ))}
    </ul>
  );
}

function NumberField({
  label,
  value,
  invalid,
  onChange,
  min = 0,
  max,
}: {
  label: string;
  value: number;
  invalid?: boolean;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      <Input
        type="number"
        inputMode="numeric"
        step={1}
        min={min}
        max={max}
        className="h-8 font-mono"
        aria-invalid={invalid || undefined}
        value={Number.isNaN(value) ? '' : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={value === option.value ? 'outline' : 'ghost'}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

const hasIssue = (issues: FrameEditIssue[], field: FrameEditIssue['field']) =>
  issues.some((issue) => issue.field === field);

function CropControls({
  edit,
  issues,
}: {
  edit: EditOf<'crop'> | EditOf<'erase'> | EditOf<'restore'>;
  issues: FrameEditIssue[];
}) {
  const dispatch = useEditorDispatch();
  const set = (patch: Partial<EditOf<'crop'>['rect']>) =>
    dispatch({
      type: 'set',
      edit: { ...edit, rect: { ...edit.rect, ...patch } },
    });
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        {(['x', 'y', 'width', 'height'] as const).map((field) => (
          <NumberField
            key={field}
            label={
              field === 'x' || field === 'y'
                ? field.toUpperCase()
                : field === 'width'
                  ? 'Width'
                  : 'Height'
            }
            value={edit.rect[field]}
            min={field === 'x' || field === 'y' ? 0 : 1}
            invalid={hasIssue(issues, field)}
            onChange={(value) => set({ [field]: value })}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Drag on the canvas to mark a rectangle, then Apply. Eraser clears alpha;
        Restore recovers erased pixels while preserving other edits.
      </p>
      <Issues issues={issues} />
    </div>
  );
}

function ResizeControls({
  edit,
  issues,
}: {
  edit: EditOf<'resize'>;
  issues: FrameEditIssue[];
}) {
  const dispatch = useEditorDispatch();
  const size = useEditor((state) => state.size);
  const lockAspect = useEditor((state) => state.lockAspect);
  const scale = (factor: number) =>
    dispatch({
      type: 'set',
      edit: {
        ...edit,
        width: Math.max(1, Math.round(size.width * factor)),
        height: Math.max(1, Math.round(size.height * factor)),
      },
    });
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <NumberField
          label="Width"
          value={edit.width}
          min={1}
          invalid={hasIssue(issues, 'width')}
          onChange={(width) => dispatch({ type: 'resize-width', width })}
        />
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Lock aspect ratio"
          aria-pressed={lockAspect}
          onClick={() => dispatch({ type: 'lock-aspect', locked: !lockAspect })}
        >
          {lockAspect ? (
            <Lock aria-hidden="true" />
          ) : (
            <Unlock aria-hidden="true" />
          )}
        </Button>
        <NumberField
          label="Height"
          value={edit.height}
          min={1}
          invalid={hasIssue(issues, 'height')}
          onChange={(height) => dispatch({ type: 'resize-height', height })}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {[0.5, 2, 3, 4].map((factor) => (
          <Button
            key={factor}
            size="sm"
            variant="ghost"
            onClick={() => scale(factor)}
          >
            {factor < 1 ? '½×' : `${factor}×`}
          </Button>
        ))}
      </div>
      <Choice
        label="Interpolation"
        value={edit.interpolation}
        options={[
          { value: 'nearest', label: 'Nearest' },
          { value: 'smooth', label: 'Smooth' },
        ]}
        onChange={(interpolation) =>
          dispatch({ type: 'set', edit: { ...edit, interpolation } })
        }
      />
      <p className="text-xs text-muted-foreground">
        Nearest keeps pixel art crisp. Smooth blends neighboring pixels.
      </p>
      <Issues issues={issues} />
    </div>
  );
}

function RotateControls({ edit }: { edit: EditOf<'rotate'> }) {
  const dispatch = useEditorDispatch();
  return (
    <Choice
      label="Clockwise rotation"
      value={edit.quarterTurns}
      options={[
        { value: 1, label: '90°' },
        { value: 2, label: '180°' },
        { value: 3, label: '270°' },
      ]}
      onChange={(quarterTurns) =>
        dispatch({ type: 'set', edit: { type: 'rotate', quarterTurns } })
      }
    />
  );
}

function FlipControls({ edit }: { edit: EditOf<'flip'> }) {
  const dispatch = useEditorDispatch();
  return (
    <Choice
      label="Flip direction"
      value={edit.axis}
      options={[
        { value: 'horizontal', label: 'Horizontal' },
        { value: 'vertical', label: 'Vertical' },
      ]}
      onChange={(axis) =>
        dispatch({ type: 'set', edit: { type: 'flip', axis } })
      }
    />
  );
}

function BackgroundControls({
  edit,
  issues,
}: {
  edit: EditOf<'remove-background'>;
  issues: FrameEditIssue[];
}) {
  const dispatch = useEditorDispatch();
  const colorSource = useEditor((state) => state.colorSource);
  const picking = useEditor((state) => state.picking);
  const set = (patch: Partial<EditOf<'remove-background'>>) =>
    dispatch({ type: 'set', edit: { ...edit, ...patch } });
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label="Background color"
          className="h-8 w-10 cursor-pointer rounded border bg-surface"
          value={toHex(edit.color)}
          onChange={(event) => {
            const color = fromHex(event.target.value);
            if (color) dispatch({ type: 'pick', color });
          }}
        />
        <span className="grid min-w-0 flex-1">
          <span className="font-mono text-xs">{toHex(edit.color)}</span>
          <span className="text-xs text-muted-foreground">
            {COLOR_SOURCE[colorSource]}
          </span>
        </span>
        <Button
          size="sm"
          variant={picking ? 'outline' : 'ghost'}
          aria-pressed={picking}
          onClick={() => dispatch({ type: 'picking', picking: !picking })}
        >
          <Pipette aria-hidden="true" />
          Pick
        </Button>
      </div>
      {picking && (
        <p className="text-xs text-muted-foreground">
          Click a pixel of the frame on the canvas.
        </p>
      )}
      <label className="grid gap-1 text-xs text-muted-foreground">
        <span className="flex justify-between">
          Tolerance
          <span className="font-mono text-foreground">{edit.tolerance}</span>
        </span>
        <input
          type="range"
          min={0}
          max={255}
          step={1}
          className="accent-[var(--accent-text)]"
          value={edit.tolerance}
          onChange={(event) => set({ tolerance: event.target.valueAsNumber })}
        />
      </label>
      <Choice
        label="Removal mode"
        value={edit.mode}
        options={[
          { value: 'contiguous', label: 'Contiguous' },
          { value: 'global', label: 'Global' },
        ]}
        onChange={(mode) => set({ mode })}
      />
      <p className="text-xs text-muted-foreground">
        {edit.mode === 'contiguous'
          ? 'Clears matching pixels connected to the frame edges.'
          : 'Clears every matching pixel in the frame.'}
      </p>
      <Issues issues={issues} />
    </div>
  );
}
