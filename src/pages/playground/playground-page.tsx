import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  ImagePlus,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ProjectSnapshot } from '@/core/archive/project-archive';
import type { SpriteAnimation } from '@/core/models/animation';
import { createPlaybackSampler } from '@/core/animation/playback';
import { moveSprite, type Movement } from '@/core/playground/movement';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { storageDatabase } from '@/features/storage/storage';
import { snapshotProject } from '@/infrastructure/repositories/project-portability';
import { createPixelJobs } from '@/infrastructure/workers/pixel-jobs';
import { prepareAssetImage } from '@/infrastructure/browser/asset-images';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ColorInput } from '@/shared/components/ui/color-input';
import { NumberInput } from '@/shared/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';

const UNASSIGNED = '__none__';
const directions = ['up', 'down', 'left', 'right'] as const;
const actions = ['idle', 'walk', 'run'] as const;
type Action = (typeof actions)[number];
type Direction = (typeof directions)[number];
type MoveKey = 'w' | 'a' | 's' | 'd';
type Mappings = Record<string, string>;

const DIRECTION_META: Record<
  Direction,
  { label: string; aliases: readonly string[]; key: MoveKey }
> = {
  up: { label: 'North', aliases: ['up', 'north'], key: 'w' },
  down: { label: 'South', aliases: ['down', 'south'], key: 's' },
  left: { label: 'West', aliases: ['left', 'west'], key: 'a' },
  right: { label: 'East', aliases: ['right', 'east'], key: 'd' },
};

const KEY_TO_MOVE: Record<string, MoveKey> = {
  w: 'w',
  arrowup: 'w',
  a: 'a',
  arrowleft: 'a',
  s: 's',
  arrowdown: 's',
  d: 'd',
  arrowright: 'd',
};

interface Telemetry {
  status: string;
  action: Action;
  direction: Direction;
  fps: number | null;
  frame: number;
  frameCount: number;
  x: number;
  y: number;
}

function defaultMappings(animations: SpriteAnimation[]): Mappings {
  return Object.fromEntries(
    actions.flatMap((action) =>
      directions.map((direction) => {
        const aliases = DIRECTION_META[direction].aliases;
        const match =
          animations.find(
            (a) =>
              a.frameIds.length > 0 &&
              a.action.toLowerCase() === action &&
              aliases.includes(a.direction.toLowerCase()),
          ) ??
          animations.find(
            (a) =>
              a.frameIds.length > 0 &&
              a.action.toLowerCase() === action &&
              a.direction.toLowerCase() === 'single',
          );
        return [`${action}:${direction}`, match?.id ?? ''];
      }),
    ),
  );
}

function DirectionIcon({ direction }: { direction: Direction }) {
  const props = {
    size: 13,
    className: 'shrink-0 text-muted-foreground',
    'aria-hidden': true as const,
  };
  switch (direction) {
    case 'up':
      return <ArrowUp {...props} />;
    case 'down':
      return <ArrowDown {...props} />;
    case 'left':
      return <ArrowLeft {...props} />;
    case 'right':
      return <ArrowRight {...props} />;
  }
}

function InspectorSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group/sec border-b border-border/80 last:border-b-0"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-medium tracking-wide text-foreground select-none hover:bg-accent/50 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronRight
          size={14}
          className="shrink-0 text-muted-foreground transition-transform group-open/sec:rotate-90"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-3.5 px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}

export function PlaygroundPage() {
  const { projectId = '' } = useParams();
  const query = useCallback(
    () => snapshotProject(storageDatabase, projectId),
    [projectId],
  );
  const { state, retry } = useProjectQuery(query);
  return (
    <div className="w-full px-4 py-4 lg:px-6">
      {state.status === 'loading' ? (
        <div className="space-y-4">
          <Button asChild variant="ghost" size="sm">
            <Link to={`/projects/${projectId}`}>
              <ArrowLeft aria-hidden="true" />
              Back to workspace
            </Link>
          </Button>
          <p role="status">Loading playground…</p>
        </div>
      ) : state.status === 'error' ? (
        <div className="space-y-4">
          <Button asChild variant="ghost" size="sm">
            <Link to={`/projects/${projectId}`}>
              <ArrowLeft aria-hidden="true" />
              Back to workspace
            </Link>
          </Button>
          <div role="alert" className="space-y-3">
            <p>Project data is unavailable.</p>
            <Button onClick={retry}>Retry playground</Button>
          </div>
        </div>
      ) : (
        <Playground
          key={projectId}
          projectId={projectId}
          snapshot={state.data}
        />
      )}
    </div>
  );
}

function Playground({
  projectId,
  snapshot,
}: {
  projectId: string;
  snapshot: ProjectSnapshot;
}) {
  const [mappings, setMappings] = useState(() =>
    defaultMappings(snapshot.animations),
  );
  const [speed, setSpeed] = useState(120);
  const [runMultiplier, setRunMultiplier] = useState(2);
  const [zoom, setZoom] = useState(3);
  const [running, setRunning] = useState(false);
  const [background, setBackground] = useState('#18181b');
  const [backgroundImage, setBackgroundImage] = useState<{
    url: string;
    name: string;
  }>();
  const [showGrid, setShowGrid] = useState(true);
  const [showPivot, setShowPivot] = useState(true);
  const [showBounds, setShowBounds] = useState(false);
  const [backgroundError, setBackgroundError] = useState('');
  const [renderError, setRenderError] = useState('');
  const [activeKeys, setActiveKeys] = useState<MoveKey[]>([]);
  const [shiftHeld, setShiftHeld] = useState(false);
  const [telemetry, setTelemetry] = useState<Telemetry>({
    status: 'Idle · down',
    action: 'idle',
    direction: 'down',
    fps: null,
    frame: 0,
    frameCount: 0,
    x: 400,
    y: 220,
  });

  const canvas = useRef<HTMLCanvasElement>(null);
  const keys = useRef<MoveKey[]>([]);
  const shift = useRef(false);
  const position = useRef<Movement>({
    x: 400,
    y: 220,
    direction: 'down',
    moving: false,
  });
  const options = useRef({
    mappings,
    speed,
    runMultiplier,
    zoom,
    running,
    showGrid,
    showPivot,
    showBounds,
  });
  const backgroundController = useRef<AbortController | null>(null);
  const backgroundUrl = useRef('');

  useEffect(() => {
    options.current = {
      mappings,
      speed,
      runMultiplier,
      zoom,
      running,
      showGrid,
      showPivot,
      showBounds,
    };
  }, [
    mappings,
    speed,
    runMultiplier,
    zoom,
    running,
    showGrid,
    showPivot,
    showBounds,
  ]);

  useEffect(
    () => () => {
      backgroundController.current?.abort();
      if (backgroundUrl.current) URL.revokeObjectURL(backgroundUrl.current);
    },
    [],
  );

  useEffect(
    () => () => {
      if (backgroundImage) URL.revokeObjectURL(backgroundImage.url);
    },
    [backgroundImage],
  );

  const syncKeys = useCallback(() => {
    setActiveKeys([...keys.current]);
    setShiftHeld(shift.current);
  }, []);

  const clearKeys = useCallback(() => {
    keys.current = [];
    shift.current = false;
    setActiveKeys([]);
    setShiftHeld(false);
  }, []);

  const centerSprite = useCallback(() => {
    position.current = {
      x: 400,
      y: 220,
      direction: 'down',
      moving: false,
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const pixels = createPixelJobs();
    const controller = new AbortController();
    const pending = new Set<string>();
    const failed = new Set<string>();
    const animations = new Map(
      snapshot.animations.map((animation) => [
        animation.id,
        {
          animation,
          playback: createPlaybackSampler(
            animation.frameIds.length,
            animation.fps,
            animation.loopMode,
            animation.frameDurationsMs,
          ),
        },
      ]),
    );
    const assets = new Map(snapshot.assets.map((asset) => [asset.id, asset]));
    const frames = new Map(snapshot.frames.map((frame) => [frame.id, frame]));
    let last = 0;
    let started = 0;
    let selected = '';
    let lastTelemetryKey = '';
    let request = 0;

    const draw = (now: number) => {
      if (controller.signal.aborted) return;
      const settings = options.current;
      const previous = position.current;
      const isRunning = settings.running || shift.current;
      const movement = moveSprite(
        previous,
        keys.current,
        last ? now - last : 0,
        settings.speed * (isRunning ? settings.runMultiplier : 1),
        { width: 800, height: 440 },
      );
      position.current = movement;
      last = now;
      const action: Action = movement.moving
        ? isRunning
          ? 'run'
          : 'walk'
        : 'idle';
      const id = settings.mappings[`${action}:${movement.direction}`] ?? '';
      if (id !== selected) {
        selected = id;
        started = now;
      }
      const prepared = animations.get(id);
      const animation = prepared?.animation;
      let sampleIndex = 0;
      const frameCount = animation?.frameIds.length ?? 0;

      context.clearRect(0, 0, 800, 440);
      if (settings.showGrid) {
        context.strokeStyle = 'rgba(128,128,128,0.18)';
        context.lineWidth = 1;
        for (let x = 0; x <= 800; x += 40) {
          context.beginPath();
          context.moveTo(x, 0);
          context.lineTo(x, 440);
          context.stroke();
        }
        for (let y = 0; y <= 440; y += 40) {
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(800, y);
          context.stroke();
        }
      }

      if (animation?.frameIds.length) {
        const sample = prepared!.playback.sample(now - started);
        sampleIndex = sample.index;
        const frame = frames.get(animation.frameIds[sample.index] ?? '');
        if (frame) {
          const bitmap = pixels.peekFrame(frame);
          if (bitmap) {
            context.imageSmoothingEnabled = false;
            const pivot = frame.pivot ?? { x: 0.5, y: 1 };
            const drawW = bitmap.width * settings.zoom;
            const drawH = bitmap.height * settings.zoom;
            const drawX = movement.x - drawW * pivot.x;
            const drawY = movement.y - drawH * pivot.y;
            context.drawImage(bitmap, drawX, drawY, drawW, drawH);
            if (settings.showBounds) {
              context.save();
              context.strokeStyle = 'rgba(163, 230, 53, 0.75)';
              context.lineWidth = 1;
              context.setLineDash([4, 3]);
              context.strokeRect(
                Math.round(drawX) + 0.5,
                Math.round(drawY) + 0.5,
                Math.round(drawW),
                Math.round(drawH),
              );
              context.restore();
            }
          } else if (
            !pending.has(frame.id) &&
            !failed.has(frame.id) &&
            pending.size < 2
          ) {
            const asset = assets.get(frame.sourceAssetId);
            if (asset) {
              pending.add(frame.id);
              void pixels
                .renderFrame(frame, asset.blob, { signal: controller.signal })
                .then((result) => {
                  if (
                    !controller.signal.aborted &&
                    result.status === 'failed'
                  ) {
                    failed.add(frame.id);
                    setRenderError(result.error.message);
                  }
                })
                .finally(() => pending.delete(frame.id));
            }
          }
        }
      }

      if (settings.showPivot) {
        context.fillStyle = '#a3e635';
        context.fillRect(movement.x - 3, movement.y - 1, 6, 2);
        context.fillRect(movement.x - 1, movement.y - 3, 2, 6);
      }

      const rx = Math.round(movement.x);
      const ry = Math.round(movement.y);
      const statusText = `${action[0]!.toUpperCase()}${action.slice(1)} · ${movement.direction}${animation ? ` · ${animation.name}` : ' · assign an animation'}`;
      const telemetryKey = `${statusText}|${sampleIndex}|${frameCount}|${rx}|${ry}`;
      if (telemetryKey !== lastTelemetryKey) {
        lastTelemetryKey = telemetryKey;
        setTelemetry({
          status: statusText,
          action,
          direction: movement.direction,
          fps: animation?.fps ?? null,
          frame: frameCount > 0 ? sampleIndex + 1 : 0,
          frameCount,
          x: rx,
          y: ry,
        });
      }

      request = requestAnimationFrame(draw);
    };

    request = requestAnimationFrame(draw);
    const clear = () => {
      keys.current = [];
      shift.current = false;
      last = 0;
      setActiveKeys([]);
      setShiftHeld(false);
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      controller.abort();
      cancelAnimationFrame(request);
      pixels.dispose();
      clear();
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [snapshot]);

  const playableAnimations = useMemo(
    () => snapshot.animations.filter((a) => a.frameIds.length > 0),
    [snapshot.animations],
  );

  const assignedCount = useMemo(
    () => Object.values(mappings).filter(Boolean).length,
    [mappings],
  );

  const pressDirection = (moveKey: MoveKey) => {
    keys.current = [...keys.current.filter((k) => k !== moveKey), moveKey];
    syncKeys();
  };

  const releaseDirection = (moveKey: MoveKey) => {
    keys.current = keys.current.filter((k) => k !== moveKey);
    syncKeys();
  };

  const dpadKeyClass = (moveKey: MoveKey) =>
    cn(
      'flex size-9 cursor-pointer items-center justify-center rounded-md border font-mono text-xs font-semibold transition-colors select-none',
      activeKeys.includes(moveKey)
        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
        : 'border-border/80 bg-background/80 text-foreground backdrop-blur-xs hover:border-muted-foreground/70 hover:bg-accent',
    );

  const adjustZoom = (delta: number) => {
    setZoom((current) =>
      Math.max(0.25, Math.min(16, Number((current + delta).toFixed(2)))),
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link to={`/projects/${projectId}`}>
              <ArrowLeft aria-hidden="true" />
              Back to workspace
            </Link>
          </Button>
          <div className="border-l pl-3">
            <h1 className="text-base font-semibold tracking-tight">
              Animation Playground
            </h1>
            <p className="text-xs text-muted-foreground">
              {snapshot.project.name}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={centerSprite}
            title="Reset sprite to center"
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset position
          </Button>
        </div>
      </header>

      {!snapshot.animations.length && (
        <p className="rounded-md border bg-surface p-4 text-sm">
          Create animations in the workspace first, then assign them here.
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        {/* 75% Left Column: Game Stage + Telemetry + Action Mapping Matrix */}
        <div className="min-w-0 space-y-4">
          <section
            className="min-w-0 space-y-2.5"
            aria-label="Movement preview"
          >
            <div className="relative overflow-hidden rounded-lg border bg-surface">
              <canvas
                ref={canvas}
                width={800}
                height={440}
                tabIndex={0}
                role="application"
                aria-label="Playground movement: focus here and use W A S D or Arrow keys; hold Shift to run"
                className="block aspect-[20/11] w-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                style={{
                  backgroundColor: background,
                  backgroundImage: backgroundImage
                    ? `url("${backgroundImage.url}")`
                    : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
                onBlur={clearKeys}
                onKeyDown={(event) => {
                  if (
                    event.nativeEvent.isComposing ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.metaKey
                  )
                    return;
                  const raw = event.key.toLowerCase();
                  if (raw === 'shift') {
                    event.preventDefault();
                    if (!shift.current) {
                      shift.current = true;
                      syncKeys();
                    }
                    return;
                  }
                  const mapped = KEY_TO_MOVE[raw];
                  if (!mapped) return;
                  event.preventDefault();
                  if (!keys.current.includes(mapped)) {
                    keys.current.push(mapped);
                    syncKeys();
                  }
                }}
                onKeyUp={(event) => {
                  const raw = event.key.toLowerCase();
                  if (raw === 'shift') {
                    shift.current = false;
                    syncKeys();
                    return;
                  }
                  const mapped = KEY_TO_MOVE[raw];
                  if (!mapped) return;
                  keys.current = keys.current.filter((k) => k !== mapped);
                  syncKeys();
                }}
              />

              {/* Top-left: Live preview badge */}
              <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-md border border-border/80 bg-background/80 px-2.5 py-1 text-xs font-medium backdrop-blur-xs">
                <span className="size-2 rounded-full bg-primary" />
                Live preview
              </div>

              {/* Top-right: Quick zoom stepper */}
              <div className="absolute top-3 right-3 flex items-center overflow-hidden rounded-md border border-border/80 bg-background/80 backdrop-blur-xs">
                <button
                  type="button"
                  aria-label="Zoom out sprite"
                  onClick={() => adjustZoom(-0.5)}
                  disabled={zoom <= 0.25}
                  className="flex size-7 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
                >
                  <Minus size={12} aria-hidden="true" />
                </button>
                <span className="min-w-12 px-1.5 text-center font-mono text-xs">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in sprite"
                  onClick={() => adjustZoom(0.5)}
                  disabled={zoom >= 16}
                  className="flex size-7 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
                >
                  <Plus size={12} aria-hidden="true" />
                </button>
              </div>

              {/* Bottom-left: Interactive WASD / Arrow D-pad with live keyboard highlight */}
              <div
                className="absolute bottom-3 left-3 flex items-end gap-2"
                aria-label="Touch movement controls"
              >
                <div className="grid grid-cols-3 gap-1">
                  <span />
                  <button
                    type="button"
                    aria-label="Move up"
                    className={dpadKeyClass('w')}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pressDirection('w');
                    }}
                    onPointerUp={() => releaseDirection('w')}
                    onPointerCancel={() => releaseDirection('w')}
                    onBlur={clearKeys}
                  >
                    W
                  </button>
                  <span />
                  <button
                    type="button"
                    aria-label="Move left"
                    className={dpadKeyClass('a')}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pressDirection('a');
                    }}
                    onPointerUp={() => releaseDirection('a')}
                    onPointerCancel={() => releaseDirection('a')}
                    onBlur={clearKeys}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    className={dpadKeyClass('s')}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pressDirection('s');
                    }}
                    onPointerUp={() => releaseDirection('s')}
                    onPointerCancel={() => releaseDirection('s')}
                    onBlur={clearKeys}
                  >
                    S
                  </button>
                  <button
                    type="button"
                    aria-label="Move right"
                    className={dpadKeyClass('d')}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pressDirection('d');
                    }}
                    onPointerUp={() => releaseDirection('d')}
                    onPointerCancel={() => releaseDirection('d')}
                    onBlur={clearKeys}
                  >
                    D
                  </button>
                </div>
                {(running || shiftHeld) && (
                  <span className="rounded border border-primary bg-primary/15 px-2 py-1 font-mono text-[11px] font-medium text-accent-text backdrop-blur-xs">
                    RUN {runMultiplier}×
                  </span>
                )}
              </div>

              {/* Bottom-right: Center sprite */}
              <div className="absolute right-3 bottom-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="bg-background/80 backdrop-blur-xs"
                  onClick={centerSprite}
                >
                  Center sprite
                </Button>
              </div>
            </div>

            {/* Live Telemetry Bar */}
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-lg border bg-surface px-3.5 py-2 font-mono text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    telemetry.action === 'idle'
                      ? 'bg-muted-foreground/60'
                      : 'bg-primary',
                  )}
                />
                <p role="status" className="text-foreground">
                  {telemetry.status}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <DirectionIcon direction={telemetry.direction} />
                  {DIRECTION_META[telemetry.direction].label}
                </span>
                <span>{telemetry.fps ? `${telemetry.fps} FPS` : '— FPS'}</span>
                <span>
                  Frame{' '}
                  {telemetry.frameCount > 0
                    ? `${telemetry.frame}/${telemetry.frameCount}`
                    : '—'}
                </span>
                <span>
                  X: {telemetry.x} Y: {telemetry.y}
                </span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Click the canvas to move with W A S D or Arrow keys. Hold Shift to
              run, or press and hold the on-screen D-pad.
            </p>

            {renderError && (
              <p role="alert" className="text-sm text-destructive">
                {renderError} Reopen the playground to retry rendering.
              </p>
            )}
          </section>

          {/* Action & Direction Mapping Matrix */}
          <section
            className="rounded-lg border bg-surface"
            aria-label="Action and direction mapping"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">Action Mapping</h2>
                <p className="text-xs text-muted-foreground">
                  {assignedCount} / 12 slots assigned
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={playableAnimations.length === 0}
                onClick={() => {
                  const next = defaultMappings(snapshot.animations);
                  setMappings(next);
                  const count = Object.values(next).filter(Boolean).length;
                  toast.success(`Auto-mapped ${count} of 12 slots.`);
                }}
              >
                <Sparkles size={14} aria-hidden="true" />
                Auto Map
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="w-32 px-4 py-2.5 font-medium">Direction</th>
                    {actions.map((action) => (
                      <th key={action} className="px-3 py-2.5 font-medium">
                        {action[0]!.toUpperCase() + action.slice(1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {directions.map((direction) => {
                    const meta = DIRECTION_META[direction];
                    return (
                      <tr key={direction} className="hover:bg-accent/25">
                        <td className="px-4 py-2.5 font-medium">
                          <span className="inline-flex items-center gap-2">
                            <DirectionIcon direction={direction} />
                            <span>{meta.label}</span>
                          </span>
                        </td>
                        {actions.map((action) => {
                          const slotKey = `${action}:${direction}`;
                          return (
                            <td key={action} className="px-3 py-2">
                              <Select
                                value={mappings[slotKey] || UNASSIGNED}
                                onValueChange={(value) =>
                                  setMappings((current) => ({
                                    ...current,
                                    [slotKey]:
                                      value === UNASSIGNED ? '' : value,
                                  }))
                                }
                              >
                                <SelectTrigger
                                  aria-label={`${action} ${direction}`}
                                  className="h-8 text-xs"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={UNASSIGNED}>
                                    Not assigned
                                  </SelectItem>
                                  {playableAnimations.map((animation) => (
                                    <SelectItem
                                      key={animation.id}
                                      value={animation.id}
                                    >
                                      {animation.name} / {animation.direction}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
              <span>
                Missing mappings show the pivot marker. Mappings stay temporary
                on this device.
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={assignedCount === 0}
                onClick={() => {
                  setMappings({});
                  toast.success('Cleared all action mappings.');
                }}
              >
                Clear All
              </Button>
            </div>
          </section>
        </div>

        {/* 25% Right Column: Collapsible Inspector Panel */}
        <aside
          aria-label="Playground inspector"
          className="overflow-hidden rounded-lg border bg-surface"
        >
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Inspector</h2>
          </div>

          <InspectorSection title="Movement" defaultOpen>
            <label className="block space-y-1.5 text-xs">
              <span className="text-muted-foreground">
                Movement speed (px/s)
              </span>
              <NumberInput
                min={1}
                max={1000}
                value={speed}
                onChange={(e) =>
                  setSpeed(
                    Math.max(1, Math.min(1000, Number(e.target.value) || 1)),
                  )
                }
              />
            </label>

            <div className="space-y-1.5 text-xs">
              <span className="text-muted-foreground">Run multiplier</span>
              <Select
                value={String(runMultiplier)}
                onValueChange={(value) => setRunMultiplier(Number(value))}
              >
                <SelectTrigger aria-label="Run multiplier" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1.5">1.5×</SelectItem>
                  <SelectItem value="2">2.0×</SelectItem>
                  <SelectItem value="2.5">2.5×</SelectItem>
                  <SelectItem value="3">3.0×</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-muted-foreground">Sprite scale</span>
              <NumberInput
                min={0.25}
                max={16}
                step={0.25}
                value={zoom}
                onChange={(e) =>
                  setZoom(
                    Math.max(0.25, Math.min(16, Number(e.target.value) || 1)),
                  )
                }
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={running}
                onCheckedChange={(checked) => setRunning(checked === true)}
              />
              Run while moving ({runMultiplier}× speed)
            </label>
          </InspectorSection>

          <InspectorSection title="Environment" defaultOpen>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-muted-foreground">Background color</span>
              <ColorInput
                aria-label="Background color"
                value={background}
                onChange={(e) => setBackground(e.target.value)}
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-muted-foreground">Background image</span>
              <span className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-surface px-3 py-2 text-xs text-foreground transition-colors hover:bg-accent">
                <ImagePlus
                  size={14}
                  className="shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {backgroundImage ? backgroundImage.name : 'Choose image…'}
                </span>
                <input
                  type="file"
                  aria-label="Background image"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (!file) return;
                    backgroundController.current?.abort();
                    const controller = new AbortController();
                    backgroundController.current = controller;
                    setBackgroundError('');
                    void prepareAssetImage(file, controller.signal)
                      .then((image) => {
                        if (!controller.signal.aborted) {
                          const url = URL.createObjectURL(image.blob);
                          if (backgroundUrl.current)
                            URL.revokeObjectURL(backgroundUrl.current);
                          backgroundUrl.current = url;
                          setBackgroundImage({
                            url,
                            name: file.name,
                          });
                        }
                      })
                      .catch((error: unknown) => {
                        if (!controller.signal.aborted)
                          setBackgroundError(
                            error instanceof Error
                              ? error.message
                              : 'Could not load background.',
                          );
                      });
                  }}
                />
              </span>
            </label>

            {backgroundImage && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  backgroundController.current?.abort();
                  setBackgroundImage(undefined);
                }}
              >
                Remove {backgroundImage.name}
              </Button>
            )}

            {backgroundError && (
              <p role="alert" className="text-xs text-destructive">
                {backgroundError}
              </p>
            )}
          </InspectorSection>

          <InspectorSection title="Display Overlays" defaultOpen>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
              <span>Show grid</span>
              <Checkbox
                checked={showGrid}
                onCheckedChange={(checked) => setShowGrid(checked === true)}
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
              <span>Show pivot</span>
              <Checkbox
                checked={showPivot}
                onCheckedChange={(checked) => setShowPivot(checked === true)}
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
              <span>Show sprite bounds</span>
              <Checkbox
                checked={showBounds}
                onCheckedChange={(checked) => setShowBounds(checked === true)}
              />
            </label>
          </InspectorSection>
        </aside>
      </div>
    </div>
  );
}
