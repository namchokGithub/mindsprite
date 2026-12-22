import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Lock, Pipette, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import {
  editedSize,
  validateFrameEdit,
  type FrameEditIssue,
} from '@/core/image/frame-edit';
import type { Frame, FrameEdit } from '@/core/models/frame';
import type { AlignAnchor } from '@/core/sprite/alignment';
import { offsetPlacement, planAlignment } from '@/core/sprite/alignment-plan';
import { measureFrames } from '@/features/frame-editor/measure';
import {
  useFrames,
  usePixelJobs,
  useFrameCommands,
} from '@/features/workspace/workspace-context';
import { Button } from '@/shared/components/ui/button';
import { ColorInput } from '@/shared/components/ui/color-input';
import { NumberInput } from '@/shared/components/ui/number-input';
import { Slider } from '@/shared/components/ui/slider';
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
  const { frames } = useFrames();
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
      const text = `${label} done.`;
      setMessage(text);
      toast.success(text);
    } catch (error) {
      const text = `${label} failed: ${error instanceof Error ? error.message : 'Try again.'}`;
      setMessage(text);
      toast.error(text);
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
        {frame.placement && (
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            Canvas {frame.placement.canvasWidth} ×{' '}
            {frame.placement.canvasHeight} px · offset {frame.placement.offsetX}
            , {frame.placement.offsetY}
          </p>
        )}
      </div>

      <div role="group" aria-label="Edit tool" className="flex flex-wrap gap-1">
        {KINDS.map(({ kind, label }) => (
          <Button
            key={kind}
            size="sm"
            variant={
              !state.canvasMode && state.kind === kind ? 'outline' : 'ghost'
            }
            aria-pressed={!state.canvasMode && state.kind === kind}
            onClick={() => dispatch({ type: 'choose', kind })}
          >
            {label}
          </Button>
        ))}
        <Button
          size="sm"
          variant={state.canvasMode ? 'outline' : 'ghost'}
          aria-pressed={state.canvasMode}
          onClick={() => dispatch({ type: 'canvas-mode', active: true })}
        >
          Canvas size
        </Button>
      </div>

      {state.canvasMode ? (
        <CanvasSizePanel
          frame={frame}
          index={index}
          size={size}
          frames={frames}
          selected={selected}
          busy={busy}
          run={run}
        />
      ) : (
        <>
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

          <p
            className="min-h-5 text-xs text-muted-foreground"
            aria-live="polite"
          >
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
        </>
      )}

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

const CANVAS_PRESETS = [16, 32, 48, 64, 128] as const;
const MAX_CANVAS_SIDE = 8192;

function CanvasSizePanel({
  frame,
  index,
  size,
  frames,
  selected,
  busy,
  run,
}: {
  frame: Frame;
  index: number;
  size: { width: number; height: number };
  frames: Frame[];
  selected: { frame: Frame; index: number }[];
  busy: boolean;
  run: (label: string, work: () => Promise<void>) => Promise<void>;
}) {
  const commands = useFrameCommands();
  const pixels = usePixelJobs();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const largest = useMemo(() => {
    let width = size.width;
    let height = size.height;
    for (const candidate of frames) {
      const s = editedSize(candidate.sourceRect, candidate.edits);
      if (s.width > width) width = s.width;
      if (s.height > height) height = s.height;
    }
    return { width, height };
  }, [frames, size.width, size.height]);

  const [width, setWidth] = useState(
    () => frame.placement?.canvasWidth ?? largest.width,
  );
  const [height, setHeight] = useState(
    () => frame.placement?.canvasHeight ?? largest.height,
  );
  const [anchor, setAnchor] = useState<AlignAnchor>('bottom');
  const [offsetX, setOffsetX] = useState(() => frame.placement?.offsetX ?? 0);
  const [offsetY, setOffsetY] = useState(() => frame.placement?.offsetY ?? 0);

  const validCanvas =
    Number.isSafeInteger(width) &&
    Number.isSafeInteger(height) &&
    width >= 1 &&
    height >= 1 &&
    width <= MAX_CANVAS_SIDE &&
    height <= MAX_CANVAS_SIDE;

  const validOffset =
    Number.isSafeInteger(offsetX) &&
    Number.isSafeInteger(offsetY) &&
    offsetX >= -MAX_CANVAS_SIDE &&
    offsetX <= MAX_CANVAS_SIDE &&
    offsetY >= -MAX_CANVAS_SIDE &&
    offsetY <= MAX_CANVAS_SIDE;

  const offsetDirty =
    validOffset &&
    (offsetX !== (frame.placement?.offsetX ?? 0) ||
      offsetY !== (frame.placement?.offsetY ?? 0));

  const applyCanvas = (targets: Frame[], label: string) =>
    run(label, async () => {
      if (!validCanvas || targets.length === 0) return;
      controller.current?.abort();
      const task = new AbortController();
      controller.current = task;
      const measured = await measureFrames(pixels, targets, task.signal);
      if (task.signal.aborted) return;
      const plan = planAlignment(
        measured,
        new Set(targets.map((target) => target.id)),
        anchor,
        { kind: 'custom', width, height },
      );
      const patches = targets.flatMap((target) => {
        const placement = plan.placements.get(target.id);
        return placement ? [{ id: target.id, placement }] : [];
      });
      if (patches.length > 0) {
        await commands.update(patches, label);
        const activePlacement = plan.placements.get(frame.id);
        if (activePlacement) {
          setOffsetX(activePlacement.offsetX);
          setOffsetY(activePlacement.offsetY);
        }
      }
    });

  return (
    <div className="grid gap-4">
      <p className="text-xs leading-5 text-muted-foreground">
        Pads frames onto a shared canvas without stretching pixels. Individual
        frames can still be adjusted below or edited with other tools.
      </p>

      <div className="grid gap-2">
        <span className="text-xs text-muted-foreground">Presets</span>
        <div className="flex flex-wrap gap-1">
          {CANVAS_PRESETS.map((preset) => (
            <Button
              key={preset}
              size="sm"
              variant={
                width === preset && height === preset ? 'outline' : 'ghost'
              }
              disabled={busy}
              onClick={() => {
                setWidth(preset);
                setHeight(preset);
              }}
            >
              {preset}×{preset}
            </Button>
          ))}
          <Button
            size="sm"
            variant={
              width === largest.width && height === largest.height
                ? 'outline'
                : 'ghost'
            }
            disabled={busy}
            onClick={() => {
              setWidth(largest.width);
              setHeight(largest.height);
            }}
          >
            Match largest ({largest.width}×{largest.height})
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Canvas width"
          value={width}
          min={1}
          max={MAX_CANVAS_SIDE}
          invalid={!Number.isSafeInteger(width) || width < 1}
          onChange={setWidth}
        />
        <NumberField
          label="Canvas height"
          value={height}
          min={1}
          max={MAX_CANVAS_SIDE}
          invalid={!Number.isSafeInteger(height) || height < 1}
          onChange={setHeight}
        />
      </div>

      <div className="grid gap-1.5">
        <span className="text-xs text-muted-foreground">Alignment</span>
        <Choice
          label="Canvas alignment"
          value={anchor}
          options={[
            { value: 'bottom', label: 'Bottom center' },
            { value: 'center', label: 'Center' },
          ]}
          onChange={setAnchor}
        />
      </div>

      <div className="grid gap-2">
        <Button
          disabled={busy || !validCanvas || frames.length === 0}
          onClick={() =>
            void applyCanvas(
              frames,
              `Set canvas size ${width}×${height} on all ${frames.length} frames`,
            )
          }
        >
          Apply to all {frames.length} frames
        </Button>
        <Button
          variant="outline"
          disabled={busy || !validCanvas}
          onClick={() =>
            void applyCanvas(
              [frame],
              `Set canvas size ${width}×${height} on frame ${index + 1}`,
            )
          }
        >
          Apply to frame {index + 1}
        </Button>
        {selected.length > 1 && (
          <Button
            variant="outline"
            disabled={busy || !validCanvas}
            onClick={() =>
              void applyCanvas(
                selected.map((item) => item.frame),
                `Set canvas size ${width}×${height} on ${selected.length} selected frames`,
              )
            }
          >
            Apply to {selected.length} selected frames
          </Button>
        )}
        {frame.placement && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              void run(`Reset canvas size on frame ${index + 1}`, () =>
                commands.update(
                  [{ id: frame.id, placement: null }],
                  `Reset canvas size on frame ${index + 1}`,
                ),
              )
            }
          >
            Reset frame {index + 1} canvas
          </Button>
        )}
      </div>

      <section
        aria-label="Adjust active frame position"
        className="grid gap-2 border-t pt-4"
      >
        <h3 className="text-xs font-medium text-muted-foreground">
          Adjust Frame {index + 1} position
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Offset X"
            value={offsetX}
            min={-MAX_CANVAS_SIDE}
            max={MAX_CANVAS_SIDE}
            invalid={!Number.isSafeInteger(offsetX)}
            onChange={setOffsetX}
          />
          <NumberField
            label="Offset Y"
            value={offsetY}
            min={-MAX_CANVAS_SIDE}
            max={MAX_CANVAS_SIDE}
            invalid={!Number.isSafeInteger(offsetY)}
            onChange={setOffsetY}
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !offsetDirty}
          onClick={() =>
            void run(`Adjust frame ${index + 1} offset`, () =>
              commands.update(
                [
                  {
                    id: frame.id,
                    placement: offsetPlacement(
                      frame.placement,
                      size,
                      offsetX,
                      offsetY,
                    ),
                  },
                ],
                `Adjust frame ${index + 1} offset`,
              ),
            )
          }
        >
          Update frame {index + 1} offset
        </Button>
      </section>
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
      <NumberInput
        inputMode="numeric"
        step={1}
        min={min}
        max={max}
        className="h-8"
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
        <ColorInput
          aria-label="Background color"
          value={toHex(edit.color)}
          onChange={(event) => {
            const color = fromHex(event.target.value);
            if (color) dispatch({ type: 'pick', color });
          }}
        />
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {COLOR_SOURCE[colorSource]}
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
      <div className="grid gap-1 text-xs text-muted-foreground">
        <span className="flex justify-between">
          Tolerance
          <span className="font-mono text-foreground">{edit.tolerance}</span>
        </span>
        <Slider
          aria-label="Tolerance"
          min={0}
          max={255}
          step={1}
          value={[edit.tolerance]}
          onValueChange={([tolerance]) => {
            if (tolerance !== undefined) set({ tolerance });
          }}
        />
      </div>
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
