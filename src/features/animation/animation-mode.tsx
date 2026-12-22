import { useMemo, useState, type FormEvent } from 'react';
import {
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '@/core/models/animation';
import { animationRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { NumberInput } from '@/shared/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useAnimation } from './animation-context';

export function Toolbar() {
  const a = useAnimation();
  const count = a.animation?.frameIds.length ?? 0;
  return (
    <div
      className="flex flex-wrap items-center gap-1"
      role="group"
      aria-label="Animation playback"
    >
      <Button
        size="sm"
        variant="ghost"
        disabled={!count}
        aria-label="Previous frame"
        onClick={() => a.seek((a.index - 1 + count) % count)}
      >
        <SkipBack />
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!count}
        onClick={a.playing ? a.pause : a.play}
      >
        {a.playing ? <Pause /> : <Play />}
        {a.playing ? 'Pause' : 'Play'}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!count}
        aria-label="Stop"
        onClick={a.stop}
      >
        <Square />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!count}
        aria-label="Next frame"
        onClick={() => a.seek((a.index + 1) % count)}
      >
        <SkipForward />
      </Button>
      <span
        className="px-2 font-mono text-xs"
        role="status"
        aria-label="Animation frame counter"
      >
        {count ? a.index + 1 : 0} / {count} · {(a.duration / 1000).toFixed(2)} s
      </span>
    </div>
  );
}

const presets: Record<string, string[]> = {
  single: ['single'],
  four: ['north', 'east', 'south', 'west'],
  eight: [
    'north',
    'north-east',
    'east',
    'south-east',
    'south',
    'south-west',
    'west',
    'north-west',
  ],
};

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function AnimationSettings({ animation }: { animation: SpriteAnimation }) {
  const a = useAnimation();
  const [draft, setDraft] = useState(animation);
  const [presetValue, setPresetValue] = useState('custom');
  const isDirty =
    draft.name.trim() !== animation.name.trim() ||
    draft.action.trim() !== animation.action.trim() ||
    draft.direction !== animation.direction ||
    draft.fps !== animation.fps ||
    draft.loopMode !== animation.loopMode ||
    Boolean(draft.frameDurationsMs) !== Boolean(animation.frameDurationsMs);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty) return;
    void a.saveAnimation(draft);
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1 text-xs">
        <span>Animation preset</span>
        <Select
          value={presetValue}
          onValueChange={(preset) => {
            setPresetValue(preset);
            if (preset !== 'idle' && preset !== 'walk' && preset !== 'run')
              return;
            const { frameDurationsMs: _durations, ...value } = draft;
            void _durations;
            setDraft({
              ...value,
              action: preset,
              fps: preset === 'idle' ? 4 : preset === 'walk' ? 8 : 12,
              loopMode: 'loop',
            });
          }}
        >
          <SelectTrigger aria-label="Animation preset">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="custom">Custom settings</SelectItem>
            <SelectItem value="idle">Idle · 4 FPS</SelectItem>
            <SelectItem value="walk">Walk · 8 FPS</SelectItem>
            <SelectItem value="run">Run · 12 FPS</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <label className="block space-y-1 text-xs">
        Animation name
        <Input
          required
          maxLength={120}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <label className="block space-y-1 text-xs">
        Action
        <Input
          required
          maxLength={120}
          value={draft.action}
          onChange={(e) => setDraft({ ...draft, action: e.target.value })}
        />
      </label>
      <div className="space-y-1 text-xs">
        <span>Direction</span>
        <Select
          value={draft.direction}
          onValueChange={(direction) => setDraft({ ...draft, direction })}
        >
          <SelectTrigger aria-label="Direction">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {a.collection?.directions.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <label className="block space-y-1 text-xs">
        FPS
        <NumberInput
          min={1}
          max={60}
          step={1}
          required
          value={draft.fps}
          onChange={(e) => setDraft({ ...draft, fps: Number(e.target.value) })}
        />
      </label>
      <div className="space-y-1 text-xs">
        <span>Playback mode</span>
        <Select
          value={draft.loopMode}
          onValueChange={(mode) => {
            if (mode === 'loop' || mode === 'once' || mode === 'ping-pong')
              setDraft({ ...draft, loopMode: mode });
          }}
        >
          <SelectTrigger aria-label="Playback mode">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="loop">Loop</SelectItem>
            <SelectItem value="once">Once</SelectItem>
            <SelectItem value="ping-pong">Ping-pong</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={a.busy || !isDirty}>
        Save animation
      </Button>
    </form>
  );
}

function FramePages({
  page,
  count,
  onPage,
}: {
  page: number;
  count: number;
  onPage: (page: number) => void;
}) {
  if (count <= 64) return null;
  return (
    <nav
      aria-label="Frame library pages"
      className="my-2 flex flex-wrap items-center gap-2 text-xs"
    >
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        Previous frames
      </Button>
      <span>
        {page * 64 + 1}–{Math.min(count, (page + 1) * 64)} of {count}
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={(page + 1) * 64 >= count}
        onClick={() => onPage(page + 1)}
      >
        Next frames
      </Button>
    </nav>
  );
}

function detectDirectionPreset(directions: string[]): string {
  for (const [key, list] of Object.entries(presets)) {
    if (
      list.length === directions.length &&
      list.every((value, index) => value === directions[index])
    )
      return key;
  }
  return 'custom';
}

function CollectionSettings({ collection }: { collection: SpriteCollection }) {
  const a = useAnimation();
  const [draft, setDraft] = useState(collection);
  const [custom, setCustom] = useState(collection.directions.join(', '));
  const [preset, setPreset] = useState(() =>
    detectDirectionPreset(collection.directions),
  );
  const [confirm, setConfirm] = useState(false);
  const [framePage, setFramePage] = useState(0);
  const page = Math.min(
    framePage,
    Math.max(0, Math.ceil(a.frames.length / 64) - 1),
  );
  const resolvedDirections =
    preset === 'custom'
      ? custom
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean)
      : presets[preset]!;
  const isDirty =
    draft.name.trim() !== collection.name.trim() ||
    !sameList(resolvedDirections, collection.directions) ||
    !sameList(draft.frameIds, collection.frameIds);
  return (
    <details className="group/details rounded-md border bg-background/40 p-3">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={14}
          className="shrink-0 text-muted-foreground transition-transform group-open/details:rotate-90"
          aria-hidden="true"
        />
        Collection settings
      </summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isDirty) return;
          void a.saveCollection({ ...draft, directions: resolvedDirections });
        }}
      >
        <label className="block space-y-1 text-xs">
          Collection name
          <Input
            required
            maxLength={120}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <div className="space-y-1 text-xs">
          <span>Directions</span>
          <Select
            value={preset}
            onValueChange={(next) => {
              setPreset(next);
              if (next !== 'custom' && presets[next])
                setCustom(presets[next].join(', '));
            }}
          >
            <SelectTrigger aria-label="Directions">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="single">Single</SelectItem>
              <SelectItem value="four">Four directions</SelectItem>
              <SelectItem value="eight">Eight directions</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {preset === 'custom' && (
          <label className="block space-y-1 text-xs">
            Custom directions (comma separated)
            <Input
              required
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </label>
        )}
        <FramePages page={page} count={a.frames.length} onPage={setFramePage} />
        <fieldset className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <legend className="text-xs">
              Collection frames ({draft.frameIds.length} / {a.frames.length})
            </legend>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                disabled={draft.frameIds.length === a.frames.length}
                onClick={() =>
                  setDraft({ ...draft, frameIds: a.frames.map((f) => f.id) })
                }
              >
                Select all
              </Button>
              {a.selectedFrames.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      frameIds: a.selectedFrames.map((f) => f.id),
                    })
                  }
                >
                  Use selected
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                disabled={draft.frameIds.length === 0}
                onClick={() => setDraft({ ...draft, frameIds: [] })}
              >
                Clear
              </Button>
            </div>
          </div>
          <div className="subtle-scroll grid max-h-44 grid-cols-2 gap-1 rounded border p-2">
            {a.frames.slice(page * 64, (page + 1) * 64).map((f, i) => (
              <label
                key={f.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-accent"
              >
                <Checkbox
                  checked={draft.frameIds.includes(f.id)}
                  onCheckedChange={(checked) =>
                    setDraft({
                      ...draft,
                      frameIds:
                        checked === true
                          ? [...draft.frameIds, f.id]
                          : draft.frameIds.filter((id) => id !== f.id),
                    })
                  }
                />
                Frame {page * 64 + i + 1}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Removing frames also removes their timeline entries. Removed
          directions use the first remaining direction.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" type="submit" disabled={a.busy || !isDirty}>
            Save collection
          </Button>
          <Button
            size="sm"
            type="button"
            variant="ghost"
            disabled={a.busy}
            onClick={() => setConfirm(true)}
          >
            Delete collection
          </Button>
        </div>
      </form>
      {confirm && (
        <div role="alert" className="mt-3 space-y-2 border-t pt-3 text-xs">
          <p>
            Delete this collection and its animations? Source frames are kept.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={a.busy}
              onClick={() =>
                void a.run(
                  () =>
                    animationRepository.deleteCollection(
                      a.project.id,
                      collection.id,
                      collection.revision,
                    ),
                  'Collection deleted.',
                )
              }
            >
              Confirm delete collection
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </details>
  );
}

export function Inspector() {
  const a = useAnimation();
  const [framePage, setFramePage] = useState(0);
  const frameIndices = useMemo(
    () => new Map(a.frames.map((frame, index) => [frame.id, index])),
    [a.frames],
  );
  const collectionCount = a.collection?.frameIds.length ?? 0;
  const page = Math.min(
    framePage,
    Math.max(0, Math.ceil(collectionCount / 64) - 1),
  );
  const [confirmation, setConfirmation] = useState<{
    id: string;
    revision: number;
  } | null>(null);
  if (a.status === 'loading')
    return <p className="p-4 text-sm">Loading animations…</p>;
  if (a.status === 'error')
    return (
      <div className="p-4" role="alert">
        Animations could not be loaded.
        <Button onClick={a.retry}>Retry animations</Button>
      </div>
    );
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Collections</h3>
        <Button
          size="sm"
          variant="outline"
          disabled={a.busy || !a.frames.length}
          onClick={() => void a.createCollection()}
        >
          New collection
        </Button>
      </div>
      {!a.collection ? (
        <p className="text-xs text-muted-foreground">
          Create frames in the Slicer, then create a collection from selected
          frames or all project frames.
        </p>
      ) : (
        <>
          <div className="space-y-1 text-xs">
            <span>Collection</span>
            <Select value={a.collection.id} onValueChange={a.chooseCollection}>
              <SelectTrigger aria-label="Collection">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {a.collections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            {a.collection.frameIds.length}{' '}
            {a.collection.frameIds.length === 1 ? 'frame' : 'frames'} ·{' '}
            {a.collection.directions.length}{' '}
            {a.collection.directions.length === 1 ? 'direction' : 'directions'}
          </p>
          <CollectionSettings
            key={`${a.collection.id}:${a.collection.revision}`}
            collection={a.collection}
          />
          <div className="flex items-center justify-between border-t pt-4">
            <h3 className="text-sm font-medium">Animations</h3>
            <Button
              size="sm"
              variant="outline"
              disabled={a.busy}
              onClick={() => void a.createAnimation()}
            >
              New animation
            </Button>
          </div>
          {a.animation ? (
            <>
              <div className="space-y-1 text-xs">
                <span>Animation</span>
                <Select
                  value={a.animation.id}
                  onValueChange={a.chooseAnimation}
                >
                  <SelectTrigger aria-label="Animation">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {a.animations
                      .filter((row) => row.collectionId === a.collection?.id)
                      .map((row) => (
                        <SelectItem key={row.id} value={row.id}>
                          {row.name} · {row.action} / {row.direction}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <AnimationSettings
                key={`${a.animation.id}:${a.animation.revision}`}
                animation={a.animation}
              />
              <Button
                size="sm"
                variant="ghost"
                disabled={a.busy}
                onClick={() =>
                  setConfirmation({
                    id: a.animation!.id,
                    revision: a.animation!.revision,
                  })
                }
              >
                Delete animation
              </Button>
              {confirmation?.id === a.animation.id && (
                <div role="alert" className="space-y-2 text-xs">
                  <p>Delete this animation? Collection frames are kept.</p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={a.busy}
                    onClick={() =>
                      void a.run(
                        () =>
                          animationRepository.deleteAnimation(
                            a.project.id,
                            confirmation.id,
                            confirmation.revision,
                          ),
                        'Animation deleted.',
                      )
                    }
                  >
                    Confirm delete animation
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmation(null)}
                  >
                    Cancel
                  </Button>
                </div>
              )}
              <details open className="group/seq">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm select-none [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    size={14}
                    className="shrink-0 text-muted-foreground transition-transform group-open/seq:rotate-90"
                    aria-hidden="true"
                  />
                  Add frames to sequence
                </summary>
                <p className="my-2 text-xs text-muted-foreground">
                  Click to append. Each frame can appear more than once.
                </p>
                <FramePages
                  page={page}
                  count={collectionCount}
                  onPage={setFramePage}
                />
                <div className="grid grid-cols-3 gap-1">
                  {a.collection.frameIds
                    .slice(page * 64, (page + 1) * 64)
                    .map((id) => (
                      <Button
                        key={id}
                        size="sm"
                        variant="outline"
                        disabled={a.busy}
                        onClick={() =>
                          void a.saveAnimation(
                            {
                              ...a.animation!,
                              frameIds: [...a.animation!.frameIds, id],
                              ...(a.animation!.frameDurationsMs
                                ? {
                                    frameDurationsMs: [
                                      ...a.animation!.frameDurationsMs,
                                      Math.round(1000 / a.animation!.fps),
                                    ],
                                  }
                                : {}),
                            },
                            'Frame added to sequence.',
                          )
                        }
                      >
                        Frame {(frameIndices.get(id) ?? -1) + 1}
                      </Button>
                    ))}
                </div>
              </details>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Create an animation to arrange and preview these frames.
            </p>
          )}
        </>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {a.notice}
      </p>
    </div>
  );
}
export function CanvasOverlay() {
  return null;
}
