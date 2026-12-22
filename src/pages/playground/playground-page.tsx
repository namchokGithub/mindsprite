import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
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
import { ImagePlus } from 'lucide-react';

const UNASSIGNED = '__none__';
const directions = ['up', 'down', 'left', 'right'] as const;
const actions = ['idle', 'walk', 'run'] as const;
type Action = (typeof actions)[number];
type Mappings = Record<string, string>;

function defaultMappings(animations: SpriteAnimation[]): Mappings {
  return Object.fromEntries(
    actions.flatMap((action) =>
      directions.map((direction) => [
        `${action}:${direction}`,
        animations.find(
          (a) =>
            a.frameIds.length > 0 &&
            a.action.toLowerCase() === action &&
            a.direction.toLowerCase() === direction,
        )?.id ?? '',
      ]),
    ),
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
    <div className="page-container">
      <Button asChild variant="ghost" size="sm" className="mb-5">
        <Link to={`/projects/${projectId}`}>Back to workspace</Link>
      </Button>
      {state.status === 'loading' ? (
        <p role="status">Loading playground…</p>
      ) : state.status === 'error' ? (
        <div role="alert">
          <p>Project data is unavailable.</p>
          <Button onClick={retry}>Retry playground</Button>
        </div>
      ) : (
        <Playground key={projectId} snapshot={state.data} />
      )}
    </div>
  );
}

function Playground({ snapshot }: { snapshot: ProjectSnapshot }) {
  const [mappings, setMappings] = useState(() =>
    defaultMappings(snapshot.animations),
  );
  const [speed, setSpeed] = useState(120);
  const [zoom, setZoom] = useState(3);
  const [running, setRunning] = useState(false);
  const [background, setBackground] = useState('#18181b');
  const [backgroundImage, setBackgroundImage] = useState<{
    url: string;
    name: string;
  }>();
  const [backgroundError, setBackgroundError] = useState('');
  const [renderError, setRenderError] = useState('');
  const [status, setStatus] = useState('Idle · down');
  const canvas = useRef<HTMLCanvasElement>(null);
  const keys = useRef<string[]>([]);
  const shift = useRef(false);
  const position = useRef<Movement>({
    x: 400,
    y: 220,
    direction: 'down',
    moving: false,
  });
  const options = useRef({ mappings, speed, zoom, running });
  const backgroundController = useRef<AbortController | null>(null);
  const backgroundUrl = useRef('');
  useEffect(() => {
    options.current = { mappings, speed, zoom, running };
  }, [mappings, speed, zoom, running]);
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
    let lastStatus = '';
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
        settings.speed * (isRunning ? 2 : 1),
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
      const message = `${action[0]!.toUpperCase()}${action.slice(1)} · ${movement.direction}${animation ? ` · ${animation.name}` : ' · assign an animation'}`;
      if (message !== lastStatus) {
        lastStatus = message;
        setStatus(message);
      }
      context.clearRect(0, 0, 800, 440);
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
      if (animation?.frameIds.length) {
        const sample = prepared!.playback.sample(now - started);
        const frame = frames.get(animation.frameIds[sample.index] ?? '');
        if (frame) {
          const bitmap = pixels.peekFrame(frame);
          if (bitmap) {
            context.imageSmoothingEnabled = false;
            const pivot = frame.pivot ?? { x: 0.5, y: 1 };
            context.drawImage(
              bitmap,
              movement.x - bitmap.width * settings.zoom * pivot.x,
              movement.y - bitmap.height * settings.zoom * pivot.y,
              bitmap.width * settings.zoom,
              bitmap.height * settings.zoom,
            );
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
      context.fillStyle = '#a3e635';
      context.fillRect(movement.x - 3, movement.y - 1, 6, 2);
      context.fillRect(movement.x - 1, movement.y - 3, 2, 6);
      request = requestAnimationFrame(draw);
    };
    request = requestAnimationFrame(draw);
    const clear = () => {
      keys.current = [];
      shift.current = false;
      last = 0;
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
  const clearKeys = () => {
    keys.current = [];
    shift.current = false;
  };
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          Animation playground
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Test {snapshot.project.name} in motion. Assign saved actions and
          directions below.
        </p>
      </header>
      {!snapshot.animations.length && (
        <p className="rounded-md border p-4 text-sm">
          Create animations in the workspace first, then assign them here.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="min-w-0 space-y-3" aria-label="Movement preview">
          <canvas
            ref={canvas}
            width={800}
            height={440}
            tabIndex={0}
            role="application"
            aria-label="Playground movement: focus here and use W A S D; hold Shift to run"
            className="block aspect-[20/11] w-full rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
              const key = event.key.toLowerCase();
              if (key === 'shift') {
                event.preventDefault();
                shift.current = true;
              }
              if (!['w', 'a', 's', 'd'].includes(key)) return;
              event.preventDefault();
              if (!keys.current.includes(key)) keys.current.push(key);
            }}
            onKeyUp={(event) => {
              const key = event.key.toLowerCase();
              if (key === 'shift') shift.current = false;
              keys.current = keys.current.filter((k) => k !== key);
            }}
          />
          <p role="status" className="font-mono text-xs text-muted-foreground">
            {status}
          </p>
          <p className="text-xs text-muted-foreground">
            Focus the preview to move with W A S D. Hold Shift to run. Release
            movement keys to return to idle. The cross marks the pivot.
          </p>
          <div
            className="flex flex-wrap gap-2"
            aria-label="Touch movement controls"
          >
            {directions.map((direction) => {
              const key = { up: 'w', down: 's', left: 'a', right: 'd' }[
                direction
              ];
              return (
                <Button
                  key={direction}
                  variant="outline"
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    keys.current = [key];
                  }}
                  onPointerUp={clearKeys}
                  onPointerCancel={clearKeys}
                  onBlur={clearKeys}
                >
                  {direction[0]!.toUpperCase() + direction.slice(1)}
                </Button>
              );
            })}
            <Button
              variant="outline"
              onClick={() => {
                position.current = {
                  x: 400,
                  y: 220,
                  direction: 'down',
                  moving: false,
                };
              }}
            >
              Center sprite
            </Button>
          </div>
          {renderError && (
            <p role="alert" className="text-sm">
              {renderError} Reopen the playground to retry rendering.
            </p>
          )}
        </section>
        <aside className="space-y-4 rounded-md border p-4">
          <label className="block space-y-2 text-sm">
            <span>Movement speed (px/s)</span>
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
          <label className="block space-y-2 text-sm">
            <span>Sprite scale</span>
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
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={running}
              onCheckedChange={(checked) => setRunning(checked === true)}
            />
            Run while moving (2× speed)
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Background color</span>
            <ColorInput
              aria-label="Background color"
              value={background}
              onChange={(e) => setBackground(e.target.value)}
            />
          </label>
          <label className="block space-y-2 text-sm">
            <span>Background image</span>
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
          <p className="text-xs text-muted-foreground">
            Backgrounds and mappings are temporary and stay on this device.
          </p>
          {backgroundError && (
            <p role="alert" className="text-sm">
              {backgroundError}
            </p>
          )}
        </aside>
      </div>
      <section className="space-y-3" aria-label="Action and direction mapping">
        <h2 className="text-lg font-medium">Action & direction mapping</h2>
        <p className="text-sm text-muted-foreground">
          Names matching idle, walk, run and up, down, left, right are assigned
          automatically. Missing mappings show the pivot marker.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          {actions.map((action) => (
            <fieldset key={action} className="space-y-3 rounded-md border p-4">
              <legend className="px-1 text-sm font-medium">
                {action[0]!.toUpperCase() + action.slice(1)}
              </legend>
              {directions.map((direction) => {
                const label = direction[0]!.toUpperCase() + direction.slice(1);
                return (
                  <div key={direction} className="space-y-1 text-xs">
                    <span>{label}</span>
                    <Select
                      value={mappings[`${action}:${direction}`] || UNASSIGNED}
                      onValueChange={(value) =>
                        setMappings((current) => ({
                          ...current,
                          [`${action}:${direction}`]:
                            value === UNASSIGNED ? '' : value,
                        }))
                      }
                    >
                      <SelectTrigger
                        aria-label={`${action} ${direction}`}
                        className="h-9"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNASSIGNED}>Not assigned</SelectItem>
                        {snapshot.animations
                          .filter((a) => a.frameIds.length)
                          .map((animation) => (
                            <SelectItem key={animation.id} value={animation.id}>
                              {animation.name} / {animation.direction}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>
      </section>
    </div>
  );
}
