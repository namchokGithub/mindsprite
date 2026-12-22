import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Eye, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Frame } from '@/core/models/frame';
import type { AlignAnchor } from '@/core/sprite/alignment';
import {
  offsetPlacement,
  planAlignment,
  type CanvasChoice,
} from '@/core/sprite/alignment-plan';
import {
  useFrameCommands,
  useFrameHistory,
  useFrames,
  usePixelJobs,
} from '@/features/workspace/workspace-context';
import { WorkspaceMessage } from '@/features/workspace/workspace-message';
import { Button } from '@/shared/components/ui/button';
import { NumberInput } from '@/shared/components/ui/number-input';
import { RadioGroup, RadioGroupItem } from '@/shared/components/ui/radio-group';
import { draftPatches, useFrameEditor } from './draft';
import { measureFrames } from './measure';
import { useFrameSize } from './use-frame-size';

/** Largest canvas side, matching the import limit. */
const MAX_SIDE = 8192;

const plural = (count: number) => `${count} frame${count === 1 ? '' : 's'}`;

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Try again.';

/** A whole number in [min, max], or null. */
function parseWhole(value: string, min: number, max: number): number | null {
  if (value.trim() === '') return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max
    ? number
    : null;
}

function Field({
  label,
  value,
  onChange,
  min,
  max,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
      {label}
      <NumberInput
        inputMode="numeric"
        step={1}
        min={min}
        max={max}
        className="h-8"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-xs text-muted-foreground">{legend}</legend>
      <RadioGroup
        name={name}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        className="gap-1.5"
      >
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50"
          >
            <RadioGroupItem value={option.value} disabled={option.disabled} />
            {option.label}
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

/** Manual X/Y offset for the active frame, saved as one update. */
function OffsetForm({
  frame,
  disabled,
  onMessage,
}: {
  frame: Frame;
  disabled: boolean;
  onMessage: (message: string) => void;
}) {
  const commands = useFrameCommands();
  const size = useFrameSize(frame);
  const [x, setX] = useState(String(frame.placement?.offsetX ?? 0));
  const [y, setY] = useState(String(frame.placement?.offsetY ?? 0));
  const offsetX = parseWhole(x, -MAX_SIDE, MAX_SIDE);
  const offsetY = parseWhole(y, -MAX_SIDE, MAX_SIDE);
  const valid = offsetX !== null && offsetY !== null && size !== null;
  const isDirty =
    valid &&
    (offsetX !== (frame.placement?.offsetX ?? 0) ||
      offsetY !== (frame.placement?.offsetY ?? 0));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty || disabled) return;
    const placement = offsetPlacement(frame.placement, size, offsetX, offsetY);
    commands.update([{ id: frame.id, placement }], 'Set frame offset').then(
      () => {
        const text = `Offset set to ${offsetX}, ${offsetY}.`;
        onMessage(text);
        toast.success(text);
      },
      (error: unknown) => {
        const text = `Offset failed: ${errorText(error)}`;
        onMessage(text);
        toast.error(text);
      },
    );
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <div className="flex gap-2">
        <Field
          label="Offset X"
          value={x}
          onChange={setX}
          min={-MAX_SIDE}
          max={MAX_SIDE}
          disabled={disabled}
        />
        <Field
          label="Offset Y"
          value={y}
          onChange={setY}
          min={-MAX_SIDE}
          max={MAX_SIDE}
          disabled={disabled}
        />
      </div>
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={!isDirty || disabled}
      >
        Set offset
      </Button>
    </form>
  );
}

function PivotForm({
  frame,
  disabled,
  onMessage,
}: {
  frame: Frame;
  disabled: boolean;
  onMessage: (message: string) => void;
}) {
  const commands = useFrameCommands();
  const { selectedFrames } = useFrames();
  const [x, setX] = useState(String((frame.pivot?.x ?? 0.5) * 100));
  const [y, setY] = useState(String((frame.pivot?.y ?? 1) * 100));
  const valid =
    x.trim() !== '' &&
    y.trim() !== '' &&
    Number.isFinite(Number(x)) &&
    Number.isFinite(Number(y)) &&
    Number(x) >= 0 &&
    Number(x) <= 100 &&
    Number(y) >= 0 &&
    Number(y) <= 100;
  const pivotDirty =
    valid &&
    (Number(x) / 100 !== (frame.pivot?.x ?? 0.5) ||
      Number(y) / 100 !== (frame.pivot?.y ?? 1));
  const save = (targets: Frame[]) =>
    commands
      .update(
        targets.map((target) => ({
          id: target.id,
          pivot: { x: Number(x) / 100, y: Number(y) / 100 },
        })),
        'Set pivot',
      )
      .then(
        () => {
          onMessage('Pivot saved.');
          toast.success('Pivot saved.');
        },
        (error: unknown) => {
          const text = errorText(error);
          onMessage(text);
          toast.error(text);
        },
      );
  return (
    <div className="grid gap-2" role="group" aria-label="Frame pivot">
      <div className="flex gap-2">
        <Field
          label="Pivot X (%)"
          value={x}
          onChange={setX}
          min={0}
          max={100}
          disabled={disabled}
        />
        <Field
          label="Pivot Y (%)"
          value={y}
          onChange={setY}
          min={0}
          max={100}
          disabled={disabled}
        />
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || !pivotDirty}
        onClick={() => void save([frame])}
      >
        Set pivot
      </Button>
      {selectedFrames.length > 1 && (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled || !valid}
          onClick={() => void save(selectedFrames)}
        >
          Set pivot on selected frames
        </Button>
      )}
    </div>
  );
}

function ActiveFrame({
  frame,
  index,
  busy,
  onMessage,
}: {
  frame: Frame;
  index: number;
  busy: boolean;
  onMessage: (message: string) => void;
}) {
  const unplaced = useMemo(() => ({ ...frame, placement: null }), [frame]);
  const size = useFrameSize(unplaced);
  const { placement } = frame;
  return (
    <section
      className="flex flex-col gap-3 border-b p-4"
      aria-label="Active frame"
    >
      <h3 className="text-xs font-medium text-muted-foreground">
        Frame {index + 1}
      </h3>
      <dl className="workspace-properties">
        <dt>Frame size</dt>
        <dd>{size ? `${size.width} × ${size.height} px` : '…'}</dd>
        <dt>Canvas</dt>
        <dd>
          {placement
            ? `${placement.canvasWidth} × ${placement.canvasHeight} px`
            : 'Not placed'}
        </dd>
        <dt>Offset</dt>
        <dd>
          {placement ? `${placement.offsetX}, ${placement.offsetY}` : '—'}
        </dd>
      </dl>
      <PivotForm
        key={`${frame.id}:${frame.pivot?.x}:${frame.pivot?.y}`}
        frame={frame}
        disabled={busy}
        onMessage={onMessage}
      />
      <OffsetForm
        key={`${frame.id}:${placement?.offsetX}:${placement?.offsetY}`}
        frame={frame}
        disabled={busy}
        onMessage={onMessage}
      />
    </section>
  );
}

type Scope = 'active' | 'selected';

/**
 * Builds an alignment preview (normalized canvas plus center or bottom
 * anchor) for the active or selected frames. Apply stores it in one update.
 */
function AlignPanel({
  busy,
  onMessage,
}: {
  busy: boolean;
  onMessage: (message: string) => void;
}) {
  const pixels = usePixelJobs();
  const commands = useFrameCommands();
  const { frames, activeFrame, selectedFrames } = useFrames();
  const draft = useFrameEditor((state) => state.draft);
  const setDraft = useFrameEditor((state) => state.setDraft);
  const [scope, setScope] = useState<Scope>('selected');
  const [anchor, setAnchor] = useState<AlignAnchor>('bottom');
  const [canvasKind, setCanvasKind] = useState<CanvasChoice['kind']>('auto');
  const [padding, setPadding] = useState('0');
  const [width, setWidth] = useState('64');
  const [height, setHeight] = useState('64');
  const [measuring, setMeasuring] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const targets: Frame[] =
    scope === 'active' ? (activeFrame ? [activeFrame] : []) : selectedFrames;
  const choice: CanvasChoice | null = (() => {
    if (canvasKind === 'auto') {
      const value = parseWhole(padding, 0, 1024);
      return value === null ? null : { kind: 'auto', padding: value };
    }
    const w = parseWhole(width, 1, MAX_SIDE);
    const h = parseWhole(height, 1, MAX_SIDE);
    return w === null || h === null
      ? null
      : { kind: 'custom', width: w, height: h };
  })();

  const preview = async () => {
    if (!choice || targets.length === 0) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setMeasuring(true);
    onMessage('');
    try {
      // An auto canvas is sized from every frame so subsets stay consistent.
      const measured = await measureFrames(
        pixels,
        choice.kind === 'auto' ? frames : targets,
        current.signal,
      );
      const plan = planAlignment(
        measured,
        new Set(targets.map((frame) => frame.id)),
        anchor,
        choice,
      );
      setDraft({
        summary: `${anchor === 'bottom' ? 'Bottom' : 'Center'}-align ${plural(plan.placements.size)} on ${plan.canvas.width} × ${plan.canvas.height} px.`,
        placements: plan.placements,
      });
    } catch (error) {
      if (!current.signal.aborted)
        onMessage(`Preview failed: ${errorText(error)}`);
    } finally {
      if (controller.current === current) setMeasuring(false);
    }
  };

  const apply = async () => {
    if (!draft) return;
    const patches = draftPatches(frames, draft);
    if (patches.length > 0) await commands.update(patches, 'Align frames');
    setDraft(null);
    onMessage(
      patches.length > 0
        ? `Aligned ${plural(patches.length)}.`
        : 'Frames were already aligned.',
    );
  };

  return (
    <section className="flex flex-col gap-4 p-4" aria-label="Align frames">
      <h3 className="text-xs font-medium text-muted-foreground">
        Align frames
      </h3>
      <Choice
        legend="Frames"
        name="align-scope"
        value={scope}
        onChange={setScope}
        options={[
          {
            value: 'selected',
            label: `Selected frames (${selectedFrames.length})`,
          },
          {
            value: 'active',
            label: 'Active frame only',
            disabled: !activeFrame,
          },
        ]}
      />
      <Choice
        legend="Canvas size"
        name="align-canvas"
        value={canvasKind}
        onChange={setCanvasKind}
        options={[
          { value: 'auto', label: 'Auto: largest frame plus padding' },
          { value: 'custom', label: 'Custom width and height' },
        ]}
      />
      {canvasKind === 'auto' ? (
        <Field
          label="Padding (px)"
          value={padding}
          onChange={setPadding}
          min={0}
          max={1024}
        />
      ) : (
        <div className="flex gap-2">
          <Field
            label="Width (px)"
            value={width}
            onChange={setWidth}
            min={1}
            max={MAX_SIDE}
          />
          <Field
            label="Height (px)"
            value={height}
            onChange={setHeight}
            min={1}
            max={MAX_SIDE}
          />
        </div>
      )}
      <Choice
        legend="Anchor"
        name="align-anchor"
        value={anchor}
        onChange={setAnchor}
        options={[
          { value: 'bottom', label: 'Bottom: shared baseline for feet' },
          { value: 'center', label: 'Center: visible pixels centered' },
        ]}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={!choice || targets.length === 0 || measuring || busy}
        onClick={() => void preview()}
      >
        <Eye aria-hidden="true" />
        {measuring ? 'Measuring frames…' : 'Preview alignment'}
      </Button>
      {draft && (
        <div
          className="flex flex-col gap-2 rounded-md border border-(--editor-guide) p-3"
          role="group"
          aria-label="Alignment preview"
        >
          <p className="text-xs">{draft.summary}</p>
          <p className="text-xs text-muted-foreground">
            Nothing is saved until you apply. Press Esc to cancel.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void apply().catch((error: unknown) =>
                  onMessage(`Apply failed: ${errorText(error)}`),
                )
              }
            >
              <Check aria-hidden="true" />
              Apply
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              <X aria-hidden="true" />
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function Inspector() {
  const { status, frames, activeFrame, selectedFrames, retry } = useFrames();
  const commands = useFrameCommands();
  const { pending } = useFrameHistory();
  const draft = useFrameEditor((state) => state.draft);
  const [message, setMessage] = useState('');
  if (status === 'loading') return <WorkspaceMessage title="Loading frames…" />;
  if (status === 'error')
    return (
      <WorkspaceMessage
        error
        title="Frames could not be loaded"
        action={
          <Button variant="outline" onClick={retry}>
            Retry frames
          </Button>
        }
      />
    );
  if (frames.length === 0)
    return (
      <WorkspaceMessage
        title="No frames yet"
        description="Use the Slicer to create frames from a source image, then align them here."
      />
    );
  if (!activeFrame)
    return (
      <WorkspaceMessage
        title="Select a frame"
        description="Click a frame in the strip. Shift-click or Cmd/Ctrl-click selects several frames for batch alignment."
      />
    );
  const placed = selectedFrames.filter((frame) => frame.placement !== null);
  const clear = () =>
    commands
      .update(
        placed.map((frame) => ({ id: frame.id, placement: null })),
        'Clear placement',
      )
      .then(
        () => {
          const text = `Cleared placement of ${plural(placed.length)}.`;
          setMessage(text);
          toast.success(text);
        },
        (error: unknown) => {
          const text = `Clear failed: ${errorText(error)}`;
          setMessage(text);
          toast.error(text);
        },
      );
  const locked = pending || draft !== null;
  return (
    <div className="flex flex-col">
      <ActiveFrame
        frame={activeFrame}
        index={frames.indexOf(activeFrame)}
        busy={locked}
        onMessage={setMessage}
      />
      <AlignPanel busy={pending} onMessage={setMessage} />
      <div className="flex flex-col gap-2 border-t p-4">
        <Button
          variant="ghost"
          size="sm"
          disabled={placed.length === 0 || locked}
          onClick={() => void clear()}
        >
          Clear placement of selected
        </Button>
        {draft && (
          <p className="text-xs text-muted-foreground">
            Apply or cancel the preview to edit offsets or placements.
          </p>
        )}
      </div>
      <p className="px-4 text-xs break-words" role="status">
        {message}
      </p>
    </div>
  );
}
