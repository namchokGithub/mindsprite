import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  ArrowLeft,
  Archive,
  Download,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { createPlaybackSampler } from '@/core/animation/playback';
import type { ProjectSnapshot } from '@/core/archive/project-archive';
import { exportBasename } from '@/core/export/naming';
import {
  DEFAULT_EXPORT_SETTINGS,
  type ExportFormat,
  type ExportSettings,
} from '@/core/export/export-settings';
import { usePreferencesStore } from '@/features/preferences/preferences-store';
import { storageDatabase } from '@/features/storage/storage';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { useExportTask } from '@/features/export/use-export-task';
import { snapshotProject } from '@/infrastructure/repositories/project-portability';
import { downloadBlob } from '@/infrastructure/browser/download';
import {
  describeExport,
  exportFrames,
  renderAnimatedPreview,
  renderSheetPreview,
  type AnimatedPreviewData,
} from '@/infrastructure/export/export-frames';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ColorInput } from '@/shared/components/ui/color-input';
import { Input } from '@/shared/components/ui/input';
import { NumberInput } from '@/shared/components/ui/number-input';
import { Progress } from '@/shared/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

const formats: { id: ExportFormat; label: string }[] = [
  { id: 'sheet', label: 'Sprite sheet PNG' },
  { id: 'png', label: 'Individual PNG (first frame)' },
  { id: 'gif', label: 'Animated GIF' },
  { id: 'webp', label: 'Individual WebP (first frame)' },
  { id: 'apng', label: 'Animated PNG (APNG)' },
  { id: 'animated-webp', label: 'Animated WebP' },
  { id: 'zip', label: 'ZIP of PNG frames + JSON' },
  { id: 'json', label: 'JSON metadata' },
];
type ExportParams = Parameters<typeof exportFrames>[0];

export function ExportPage() {
  const { projectId = '' } = useParams();
  const query = useCallback(
    () => snapshotProject(storageDatabase, projectId),
    [projectId],
  );
  const { state, retry } = useProjectQuery(query);
  return (
    <div className="page-container">
      <Button asChild variant="ghost" size="sm" className="mb-5">
        <Link to={`/projects/${projectId}`}>
          <ArrowLeft />
          Back to workspace
        </Link>
      </Button>
      {state.status === 'loading' ? (
        <p role="status">Loading export data…</p>
      ) : state.status === 'error' ? (
        <div role="alert">
          <p className="mb-3">
            Project data could not be loaded. The project may have been deleted
            or browser storage may be unavailable.
          </p>
          <Button onClick={retry}>Retry export data</Button>
        </div>
      ) : (
        <ExportContent key={projectId} snapshot={state.data} />
      )}
    </div>
  );
}

function AnimatedExportPreview({ params }: { params: ExportParams }) {
  const animation = params.animation!;
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [preview, setPreview] = useState<{
    params: ExportParams;
    data?: AnimatedPreviewData;
    error?: string;
  }>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let created: AnimatedPreviewData | undefined;
    const timer = setTimeout(() => {
      void renderAnimatedPreview(params, { signal: controller.signal })
        .then((data) => {
          if (controller.signal.aborted) {
            data.dispose();
            return;
          }
          created = data;
          elapsedRef.current = 0;
          setFrameIndex(0);
          setPlaying(true);
          setPreview({ params, data });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            setPreview({
              params,
              error:
                error instanceof Error
                  ? error.message
                  : 'Could not render preview.',
            });
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
      created?.dispose();
    };
  }, [params, attempt]);

  const current = preview?.params === params ? preview : undefined;
  const data = current?.data;

  const sampler = useMemo(
    () =>
      data
        ? createPlaybackSampler(
            data.frames.length,
            animation.fps,
            animation.loopMode,
            animation.frameDurationsMs,
          )
        : null,
    [data, animation.fps, animation.loopMode, animation.frameDurationsMs],
  );

  const draw = useCallback(
    (index: number) => {
      const el = canvasRef.current;
      const bitmap = data?.frames[index];
      if (!el || !bitmap || !data) return;
      if (el.width !== data.width || el.height !== data.height) {
        el.width = data.width;
        el.height = data.height;
      }
      const ctx = el.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.drawImage(bitmap, 0, 0);
    },
    [data],
  );

  const shownIndexRef = useRef(0);

  useEffect(() => {
    if (!data) return;
    shownIndexRef.current = 0;
    draw(0);
  }, [data, draw]);

  useEffect(() => {
    if (!data || !sampler || !playing || data.frames.length <= 1) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsedRef.current += Math.max(0, now - last);
      last = now;
      const pos = sampler.sample(elapsedRef.current);
      if (pos.index >= 0 && pos.index !== shownIndexRef.current) {
        shownIndexRef.current = pos.index;
        draw(pos.index);
        setFrameIndex(pos.index);
      }
      if (pos.finished) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, sampler, playing, draw]);

  return (
    <div className="space-y-2">
      <div className="workspace-checkerboard flex min-h-72 items-center justify-center overflow-auto rounded-md border p-6">
        {current?.error ? (
          <p role="alert" className="max-w-md text-sm text-muted-foreground">
            {current.error}
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Retry preview
            </Button>
          </p>
        ) : data ? (
          <canvas
            ref={canvasRef}
            width={data.width}
            height={data.height}
            role="img"
            aria-label="Export output preview"
            className="h-72 w-full object-contain [image-rendering:pixelated]"
          />
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Preparing animated preview…
          </p>
        )}
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (
                  !playing &&
                  animation.loopMode === 'once' &&
                  sampler &&
                  elapsedRef.current >= sampler.duration
                ) {
                  elapsedRef.current = 0;
                  shownIndexRef.current = 0;
                  draw(0);
                  setFrameIndex(0);
                }
                setPlaying((p) => !p);
              }}
            >
              {playing ? (
                <>
                  <Pause size={14} aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play size={14} aria-hidden="true" />
                  Play
                </>
              )}
            </Button>
            <span className="font-mono">
              Frame {Math.min(frameIndex + 1, data.frames.length)} /{' '}
              {data.frames.length} · {animation.fps} FPS · {animation.loopMode}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function ExportPreview({ params }: { params: ExportParams }) {
  const isAnim =
    (params.settings.format === 'gif' ||
      params.settings.format === 'apng' ||
      params.settings.format === 'animated-webp') &&
    !!params.animation;
  if (isAnim) return <AnimatedExportPreview params={params} />;
  return <StaticExportPreview params={params} />;
}

function StaticExportPreview({ params }: { params: ExportParams }) {
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<{
    params: ExportParams;
    url?: string;
    error?: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    const timer = setTimeout(() => {
      void renderSheetPreview(params, { signal: controller.signal })
        .then((blob) => {
          if (controller.signal.aborted) return;
          url = URL.createObjectURL(blob);
          setPreview({ params, url });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            setPreview({
              params,
              error:
                error instanceof Error
                  ? error.message
                  : 'Could not render preview.',
            });
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [params, attempt]);
  const current = preview?.params === params ? preview : undefined;
  return (
    <div className="workspace-checkerboard flex min-h-72 items-center justify-center overflow-auto rounded-md border p-6">
      {current?.error ? (
        <p role="alert" className="max-w-md text-sm text-muted-foreground">
          {current.error}
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry preview
          </Button>
        </p>
      ) : current?.url ? (
        <img
          src={current.url}
          alt="Export output preview"
          className="h-72 w-full object-contain [image-rendering:pixelated]"
        />
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Preparing output preview…
        </p>
      )}
    </div>
  );
}

function ExportResult({ blob, filename }: { blob: Blob; filename: string }) {
  const [resource, setResource] = useState<{ blob: Blob; url: string }>();
  const [text, setText] = useState('');
  useEffect(() => {
    let active = true;
    let created: string | undefined;
    void Promise.resolve().then(() => {
      if (active) {
        created = URL.createObjectURL(blob);
        setResource({ blob, url: created });
      }
    });
    if (blob.type === 'application/json')
      void blob
        .slice(0, 16000)
        .text()
        .then((value) => {
          if (active) setText(value);
        });
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [blob]);
  const url = resource?.blob === blob ? resource.url : '';
  if (!url)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Preparing download…
      </p>
    );
  return (
    <section
      className="space-y-3 rounded-md border bg-surface p-4"
      aria-label="Export result"
    >
      <h2 className="text-sm font-medium">Ready to download</h2>
      <p className="font-mono text-xs break-all text-muted-foreground">
        {filename} · {(blob.size / 1024).toFixed(1)} KB
      </p>
      {(blob.type === 'image/gif' ||
        blob.type === 'image/apng' ||
        blob.type === 'image/webp') && (
        <img
          src={url}
          alt="Encoded image preview"
          className="max-h-64 max-w-full [image-rendering:pixelated]"
        />
      )}
      {text && (
        <pre className="max-h-56 overflow-auto rounded border p-3 text-xs">
          {text}
        </pre>
      )}
      {text && blob.size > 16000 && (
        <p className="text-xs text-muted-foreground">
          Showing the first 16 KB. The download contains the complete JSON.
        </p>
      )}
      <Button asChild>
        <a href={url} download={filename}>
          <Download />
          Download result
        </a>
      </Button>
    </section>
  );
}

function selectedFromState(value: unknown): string[] {
  if (
    !value ||
    typeof value !== 'object' ||
    !('frameIds' in value) ||
    !Array.isArray(value.frameIds)
  )
    return [];
  return value.frameIds.filter((id): id is string => typeof id === 'string');
}
function ExportContent({ snapshot }: { snapshot: ProjectSnapshot }) {
  const location = useLocation();
  const initialIds = useMemo(
    () => selectedFromState(location.state),
    [location.state],
  );
  const [scope, setScope] = useState(() =>
    ['gif', 'apng', 'animated-webp'].includes(
      usePreferencesStore.getState().exportDefaults.format,
    ) && snapshot.animations[0]
      ? `animation:${snapshot.animations[0].id}`
      : initialIds.length
        ? 'selected'
        : 'all',
  );
  const [defaultsMessage, setDefaultsMessage] = useState('');
  const [settings, setSettings] = useState<ExportSettings>(() => ({
    ...DEFAULT_EXPORT_SETTINGS,
    ...usePreferencesStore.getState().exportDefaults,
    name: snapshot.project.name.slice(0, 120),
  }));
  const [result, setResult] = useState<{
    params: ExportParams;
    blob: Blob;
    filename: string;
    id: string;
  }>();
  const task = useExportTask();
  const animation = scope.startsWith('animation:')
    ? snapshot.animations.find((a) => a.id === scope.slice(10))
    : undefined;
  const frames = useMemo(() => {
    if (animation) {
      const byId = new Map(snapshot.frames.map((frame) => [frame.id, frame]));
      return animation.frameIds.flatMap((id) => {
        const frame = byId.get(id);
        return frame ? [frame] : [];
      });
    }
    if (scope.startsWith('animation:')) return [];
    if (scope === 'selected')
      return snapshot.frames.filter((frame) => initialIds.includes(frame.id));
    return snapshot.frames;
  }, [animation, snapshot.frames, scope, initialIds]);
  const params = useMemo<ExportParams>(
    () => ({
      frames,
      assets: snapshot.assets,
      animation,
      animations: snapshot.animations,
      settings,
    }),
    [frames, snapshot.assets, snapshot.animations, animation, settings],
  );
  const sheet = settings.format === 'sheet' || settings.format === 'json';
  const animated = ['gif', 'apng', 'animated-webp'].includes(settings.format);
  let validation = '';
  let dimensions = '';
  let outputFiles = 0;
  let outputFrames = 0;
  try {
    if (scope.startsWith('animation:') && !animation)
      throw new Error(
        'The selected animation is no longer available. Choose another frame source.',
      );
    if (!frames.length)
      throw new Error(
        'Create or select frames before exporting. Project backup is still available.',
      );
    if (animated && !animation)
      throw new Error(
        'Choose an animation to export timing and playback mode.',
      );
    if (animation && frames.length !== animation.frameIds.length)
      throw new Error(
        'This animation references missing frames. Reload the project.',
      );
    const summary = describeExport(params);
    dimensions =
      settings.format === 'zip'
        ? `Up to ${summary.width} × ${summary.height} px per PNG`
        : `${summary.width} × ${summary.height} px`;
    outputFiles = summary.files;
    outputFrames = summary.frameCount;
  } catch (error) {
    validation =
      error instanceof Error ? error.message : 'Invalid export settings.';
  }
  const patch = (next: Partial<ExportSettings>) =>
    setSettings((current) => ({ ...current, ...next }));
  const number = (
    field:
      | 'columns'
      | 'rows'
      | 'cellWidth'
      | 'cellHeight'
      | 'padding'
      | 'spacing'
      | 'startNumber'
      | 'digits'
      | 'scale'
      | 'maxTextureSize',
    label: string,
    min = 0,
    max = 8192,
    step = 1,
  ) => (
    <label className="block space-y-1 text-xs">
      {label}
      <NumberInput
        min={min}
        max={max}
        step={step}
        value={settings[field]}
        onChange={(e) => patch({ [field]: Number(e.target.value) })}
      />
    </label>
  );
  const savedDefaults = usePreferencesStore((state) => state.exportDefaults);
  const defaultsUnchanged =
    JSON.stringify(settings) === JSON.stringify(savedDefaults);
  const generate = async () => {
    if (validation) return;
    const artifact = await task.run((options) => exportFrames(params, options));
    if (artifact) {
      setResult({ params, ...artifact, id: crypto.randomUUID() });
      toast.success(`Export ready: ${artifact.filename}`);
    }
  };
  const backup = async () => {
    await task.run(async (options) => {
      const { createProjectArchive } =
        await import('@/infrastructure/archive/project-archive');
      const blob = await createProjectArchive(snapshot, options);
      options.signal.throwIfAborted();
      const filename = `${exportBasename(snapshot.project.name)}.mindsprite`;
      downloadBlob(blob, filename);
      toast.success(`Backup saved: ${filename}`);
    });
  };
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="page-heading mb-0">
          <h1>Export Center</h1>
          <p className="break-words">
            {snapshot.project.name} · Game-ready files, kept on your device.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={task.pending}
          onClick={() => void backup()}
        >
          <Archive />
          Backup project
        </Button>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
        <fieldset
          disabled={task.pending}
          className="min-w-0 space-y-5 rounded-lg border bg-surface p-4"
        >
          <legend className="px-1 text-sm font-medium">Export settings</legend>
          <Button
            variant="outline"
            size="sm"
            disabled={!!validation || defaultsUnchanged}
            onClick={() => {
              usePreferencesStore.getState().setExportDefaults(settings);
              const text = usePreferencesStore.getState().saved
                ? 'Export defaults saved for new sessions.'
                : 'Defaults apply for this session. Browser preference storage is unavailable.';
              setDefaultsMessage(text);
              toast.success(text);
            }}
          >
            Save as defaults
          </Button>
          {defaultsMessage && (
            <p role="status" className="text-xs text-muted-foreground">
              {defaultsMessage}
            </p>
          )}
          <div className="space-y-1 text-xs">
            <span>Format</span>
            <Select
              value={settings.format}
              onValueChange={(value) => {
                const format = formats.find((f) => f.id === value)?.id;
                if (format) {
                  patch({
                    format,
                    ...(['gif', 'apng', 'animated-webp'].includes(format)
                      ? { groupByActionDirection: false }
                      : {}),
                  });
                  if (
                    ['gif', 'apng', 'animated-webp'].includes(format) &&
                    !animation &&
                    snapshot.animations[0]
                  )
                    setScope(`animation:${snapshot.animations[0].id}`);
                }
              }}
            >
              <SelectTrigger aria-label="Export format" className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {formats.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 text-xs">
            <span>Frames</span>
            <Select
              value={scope}
              onValueChange={(value) => {
                setScope(value);
                if (value.startsWith('animation:'))
                  patch({ groupByActionDirection: false });
              }}
            >
              <SelectTrigger aria-label="Export frames" className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scope.startsWith('animation:') && !animation && (
                  <SelectItem value={scope} disabled>
                    Animation unavailable
                  </SelectItem>
                )}
                <SelectItem value="all">All project frames</SelectItem>
                {initialIds.length > 0 && (
                  <SelectItem value="selected">Workspace selection</SelectItem>
                )}
                {snapshot.animations.map((a) => (
                  <SelectItem key={a.id} value={`animation:${a.id}`}>
                    {a.name} · {a.action} / {a.direction}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(settings.format === 'png' || settings.format === 'webp') && (
            <p className="text-xs text-muted-foreground">
              Exports the first frame in the selection. Choose ZIP for all
              frames.
            </p>
          )}
          {sheet && (
            <div className="space-y-3 border-t pt-4">
              <h2 className="text-sm font-medium">Sheet layout</h2>
              <div className="space-y-1 text-xs">
                <span>Layout</span>
                <Select
                  value={settings.layout}
                  onValueChange={(layout) => {
                    if (
                      layout === 'grid' ||
                      layout === 'horizontal' ||
                      layout === 'vertical'
                    )
                      patch({ layout });
                  }}
                >
                  <SelectTrigger aria-label="Sheet layout" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="grid">Uniform grid</SelectItem>
                    <SelectItem value="horizontal">Horizontal strip</SelectItem>
                    <SelectItem value="vertical">Vertical strip</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {settings.layout === 'grid' && (
                  <>
                    {number('columns', 'Columns (0 = auto)')}
                    {number('rows', 'Rows (0 = auto)')}
                  </>
                )}
                {number('cellWidth', 'Cell width (0 = auto)')}
                {number('cellHeight', 'Cell height (0 = auto)')}
                {number('padding', 'Outer padding')}
                {number('spacing', 'Cell spacing')}
              </div>
            </div>
          )}
          <div className="space-y-3 border-t pt-4">
            <h2 className="text-sm font-medium">Output</h2>
            <label className="block space-y-1 text-xs">
              File name
              <Input
                required
                maxLength={120}
                value={settings.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {number('scale', 'Scale', 0.125, 8, 0.125)}
              {(settings.format === 'zip' ||
                settings.format === 'png' ||
                settings.format === 'webp') && (
                <>
                  {number('startNumber', 'Start number', 0, 999999)}
                  {number('digits', 'Number digits', 1, 8)}
                </>
              )}
            </div>
            {number('maxTextureSize', 'Maximum texture size', 1, 8192)}
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={settings.powerOfTwo}
                onCheckedChange={(checked) =>
                  patch({ powerOfTwo: checked === true })
                }
              />
              Power-of-two canvas dimensions
            </label>
            {(sheet || settings.format === 'zip') && !animation && (
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={settings.groupByActionDirection}
                    onCheckedChange={(checked) =>
                      patch({
                        groupByActionDirection: checked === true,
                        layout: 'grid',
                      })
                    }
                  />
                  Group by action and direction
                </label>
                {settings.groupByActionDirection && (
                  <p className="text-xs text-muted-foreground">
                    Each group starts on a new sheet row. Shared frames use
                    their first action/direction alphabetically; other frames
                    are unassigned. All selected entries are retained.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-1 text-xs">
              <span>Background</span>
              <Select
                value={settings.background === null ? 'transparent' : 'solid'}
                onValueChange={(value) =>
                  patch({
                    background: value === 'transparent' ? null : '#ffffff',
                  })
                }
              >
                <SelectTrigger aria-label="Export background" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transparent">Transparent</SelectItem>
                  <SelectItem value="solid">Solid color</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {settings.background !== null && (
              <label className="flex items-center justify-between gap-3 text-xs">
                <span>Background color</span>
                <ColorInput
                  aria-label="Background color"
                  value={settings.background}
                  onChange={(e) => patch({ background: e.target.value })}
                />
              </label>
            )}
          </div>
          {animated && (
            <p className="text-xs text-muted-foreground">
              Uses saved per-frame durations (or FPS) and playback mode. APNG
              preserves full RGBA pixels; WebP uses the browser encoder.
            </p>
          )}
          {settings.format === 'gif' && (
            <p className="text-xs text-muted-foreground">
              GIF uses the saved animation FPS and playback mode. Colors are
              limited to 256, alpha is binary, and timing is rounded to GIF
              centiseconds.
            </p>
          )}
        </fieldset>
        <div className="min-w-0 space-y-4">
          <section className="space-y-3" aria-labelledby="output-preview-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="output-preview-title" className="text-sm font-medium">
                Output preview
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {dimensions}
              </span>
            </div>
            {validation ? (
              <div
                role="alert"
                className="rounded-md border p-6 text-sm text-muted-foreground"
              >
                {validation}
              </div>
            ) : (
              <ExportPreview params={params} />
            )}
          </section>
          <section
            className="space-y-3 rounded-md border bg-surface p-4"
            aria-label="Export summary"
          >
            <h2 className="text-sm font-medium">Export summary</h2>
            <p className="font-mono text-xs text-muted-foreground">
              {dimensions} · {outputFrames} output{' '}
              {outputFrames === 1 ? 'frame' : 'frames'} · {outputFiles}{' '}
              {outputFiles === 1 ? 'file' : 'files'}
              {settings.format === 'zip' ? ' in ZIP' : ''}
            </p>
            <p className="text-sm text-muted-foreground">
              {frames.length} frame references ·{' '}
              {new Set(frames.map((f) => f.id)).size} unique frames
              {animation
                ? ` · ${animation.fps} FPS · ${animation.loopMode}`
                : ''}
            </p>
            <p className="text-xs text-muted-foreground">
              {settings.format === 'sheet' || settings.format === 'json'
                ? 'Preview uses the final sheet layout and output scale.'
                : animated
                  ? 'Preview plays the animation using saved timing and output scale. Generate to download the encoded file.'
                  : settings.format === 'zip'
                    ? 'Preview shows the first PNG. Each sequence entry receives a distinct numbered file.'
                    : 'Preview shows the image at the selected output scale.'}
            </p>
            <p className="text-xs text-muted-foreground">
              Exports use saved edits and frame placements. Canvas zoom, guides,
              and display DPI are excluded.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!!validation || task.pending}
                onClick={() => void generate()}
              >
                <Download />
                Generate export
              </Button>
              {task.pending && (
                <Button variant="outline" onClick={task.cancel}>
                  Cancel operation
                </Button>
              )}
            </div>
            {task.pending && (
              <Progress
                aria-label="Export progress"
                max={1}
                value={task.progress}
              />
            )}
            <p role="status" className="text-xs text-muted-foreground">
              {task.message}
            </p>
          </section>
          {result && (
            <div className="space-y-2">
              {result.params !== params && (
                <p className="text-xs text-muted-foreground">
                  Last completed export uses the earlier settings and project
                  snapshot.
                </p>
              )}
              <ExportResult
                key={result.id}
                blob={result.blob}
                filename={result.filename}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Project backup includes saved sources, frames, collections,
            animations and panel layout. Uncommitted form changes, recovery
            drafts and undo history are excluded. Restore archives from the
            Projects page.
          </p>
          <Button asChild variant="ghost" size="sm">
            <Link to={`/projects/${snapshot.project.id}`}>
              <RefreshCw />
              Continue editing
            </Link>
          </Button>
        </div>
      </div>
    </>
  );
}
