import { useMemo } from 'react';
import { toast } from 'sonner';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { RgbaBuffer } from '@/core/image/rgba-buffer';
import type { Rect } from '@/core/models/frame';
import { guideRects } from '@/core/sprite/guides';
import { gridRects, isEmptyRegion } from '@/core/sprite/grid';
import { readingOrder } from '@/core/sprite/regions';
import {
  useWorkspace,
  type WorkspaceContextValue,
} from '@/features/workspace/workspace-context';
import {
  canDecodeInWorker,
  decodeInWorker,
  decodeOnMainThread,
} from '@/infrastructure/workers/decode';
import type { JobError } from '@/infrastructure/workers/protocol';
import {
  initialDraft,
  reduceDraft,
  toGridSpec,
  type AutoParams,
  type GridParams,
  type SlicerAction,
  type SlicerDraft,
  type SlicerMethod,
} from './slicer-draft';

const JOB_MESSAGES: Record<JobError['code'], string> = {
  aborted: 'Detection was cancelled.',
  'decode-failed':
    'This image could not be decoded. It may be damaged or unsupported by this browser.',
  'job-failed': 'Sprite detection failed. Adjust the settings and try again.',
  'worker-crashed':
    'The background worker stopped, possibly out of memory. Try again.',
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

type Workspace = Pick<
  WorkspaceContextValue,
  'assets' | 'session' | 'pixels' | 'commands'
>;

/**
 * One Slicer per mounted workspace, shared by the mode's three slots. The
 * draft store holds data only; this shell runs the async work (grid empty
 * checks, the auto-slice job, Apply) and drops stale results by generation.
 */
function createSlicer({ assets, session, pixels, commands }: Workspace) {
  const store = createStore<SlicerDraft>(() =>
    initialDraft(session.getState().selectedId),
  );
  const dispatch = (action: SlicerAction) =>
    store.setState(reduceDraft(store.getState(), action), true);
  const assetOf = (id: string | null) => assets.find((a) => a.id === id);

  // Bumping `generation` orphans in-flight work; `job` is the running detection.
  let generation = 0;
  let job: { cancel(): void } | null = null;
  const restart = () => {
    job?.cancel();
    job = null;
    return ++generation;
  };

  // Decoded once per source while Skip empty frames is on; dropped as soon as
  // the option, method or source changes, after Apply, or on leaving Slicer.
  let decoded: { assetId: string; pixels: Promise<RgbaBuffer> } | null = null;
  const sourcePixels = (assetId: string) => {
    if (decoded?.assetId !== assetId) {
      const entry = {
        assetId,
        pixels: pixels
          .sourceBlob(assetId)
          .then((blob) =>
            canDecodeInWorker()
              ? decodeInWorker(blob)
              : decodeOnMainThread(blob),
          ),
      };
      entry.pixels.catch(() => {
        if (decoded === entry) decoded = null;
      });
      decoded = entry;
    }
    return decoded.pixels;
  };

  function previewGuides() {
    restart();
    const { assetId, guides } = store.getState();
    const asset = assetOf(assetId);
    if (!asset) return;
    try {
      dispatch({
        type: 'regions',
        regions: guideRects(asset, guides.vertical, guides.horizontal),
      });
    } catch (error) {
      dispatch({ type: 'regions', regions: [] });
      dispatch({ type: 'fail', text: errorText(error, 'Invalid guides.') });
    }
  }

  async function previewGrid() {
    const token = restart();
    const { assetId, grid } = store.getState();
    const asset = assetOf(assetId);
    if (!asset) return;
    const result = gridRects(asset, toGridSpec(grid));
    if (!result.ok || !grid.skipEmpty) {
      decoded = null;
      dispatch({ type: 'regions', regions: result.ok ? result.rects : [] });
      return;
    }
    dispatch({ type: 'task', task: { kind: 'checking' } });
    try {
      const buffer = await sourcePixels(asset.id);
      if (token !== generation) return;
      dispatch({
        type: 'regions',
        regions: result.rects.filter((rect) => !isEmptyRegion(buffer, rect)),
      });
    } catch (error) {
      if (token === generation)
        dispatch({
          type: 'fail',
          text: errorText(
            error,
            'The image pixels could not be read to skip empty frames.',
          ),
        });
    }
  }

  async function detect() {
    const token = restart();
    const { assetId, auto } = store.getState();
    if (!assetId) return;
    dispatch({ type: 'task', task: { kind: 'detecting', progress: 0 } });
    let blob: Blob;
    try {
      blob = await pixels.sourceBlob(assetId);
    } catch (error) {
      if (token === generation)
        dispatch({
          type: 'fail',
          text: errorText(error, 'The source image is unavailable.'),
        });
      return;
    }
    if (token !== generation) return;
    const handle = pixels.run(
      'auto-slice',
      { source: { kind: 'blob', blob }, params: auto },
      {
        onProgress: (progress) =>
          dispatch({ type: 'task', task: { kind: 'detecting', progress } }),
      },
    );
    job = handle;
    const result = await handle.result;
    if (token !== generation) return;
    job = null;
    if (result.status === 'done')
      dispatch({
        type: 'regions',
        regions: result.output,
        notice:
          result.output.length === 0
            ? {
                tone: 'info',
                text: 'No sprites found. Lower the alpha threshold or minimum area.',
              }
            : undefined,
      });
    else if (result.status === 'failed')
      dispatch({ type: 'fail', text: JOB_MESSAGES[result.error.code] });
    else dispatch({ type: 'task', task: { kind: 'idle' } });
  }

  async function apply() {
    const { assetId, regions, task } = store.getState();
    const asset = assetOf(assetId);
    if (!asset || regions.length === 0 || task.kind !== 'idle') return;
    const token = restart();
    dispatch({ type: 'task', task: { kind: 'applying' } });
    try {
      const frames = await commands.group(`Slice ${asset.name}`, () =>
        commands.create(
          readingOrder(regions).map((index) => ({
            sourceAssetId: asset.id,
            sourceRect: regions[index]!,
          })),
        ),
      );
      decoded = null;
      if (token === generation) {
        dispatch({
          type: 'applied',
          count: frames.length,
          assetName: asset.name,
        });
        toast.success(
          `Created ${frames.length} ${frames.length === 1 ? 'frame' : 'frames'} from ${asset.name}.`,
        );
      }
    } catch (error) {
      if (token === generation) {
        const text = `Frames were not created. ${errorText(error, 'Try again.')}`;
        dispatch({ type: 'fail', text });
        toast.error(text);
      }
    }
  }

  session.subscribe((state, previous) => {
    if (state.selectedId === previous.selectedId) return;
    restart();
    decoded = null;
    dispatch({ type: 'source', assetId: state.selectedId });
    if (store.getState().method === 'grid') void previewGrid();
    if (store.getState().method === 'guides') previewGuides();
  });
  void previewGrid();

  /** Canvas edits: they make the draft Manual, so pending Grid/Auto work stops. */
  const editing = (action: SlicerAction) => {
    if (store.getState().method !== 'manual') restart();
    dispatch(action);
  };

  return {
    store,
    setMethod(method: SlicerMethod) {
      if (method === store.getState().method) return;
      restart();
      decoded = null;
      dispatch({ type: 'method', method });
      if (method === 'grid') void previewGrid();
      if (method === 'guides') previewGuides();
    },
    setGrid(patch: Partial<GridParams>) {
      dispatch({ type: 'grid', patch });
      void previewGrid();
    },
    setGuides(patch: Partial<SlicerDraft['guides']>) {
      dispatch({ type: 'guides', patch });
      previewGuides();
    },
    async batchSlice(ids: string[]) {
      if (store.getState().task.kind !== 'idle' || !ids.length) return;
      const { grid, method, guides, auto } = store.getState();
      if (method === 'manual') return;
      const token = restart();
      dispatch({ type: 'task', task: { kind: 'checking' } });
      try {
        const inputs: { sourceAssetId: string; sourceRect: Rect }[] = [];
        for (const [index, id] of ids.entries()) {
          const asset = assetOf(id);
          if (!asset) throw new Error('A selected source no longer exists.');
          let regions: Rect[];
          if (method === 'guides')
            regions = guideRects(asset, guides.vertical, guides.horizontal);
          else if (method === 'auto') {
            const blob = await pixels.sourceBlob(id);
            if (token !== generation) return;
            const handle = pixels.run(
              'auto-slice',
              { source: { kind: 'blob', blob }, params: auto },
              {
                onProgress: (fraction) => {
                  if (token === generation)
                    dispatch({
                      type: 'task',
                      task: {
                        kind: 'detecting',
                        progress: (index + fraction) / ids.length,
                      },
                    });
                },
              },
            );
            job = handle;
            const result = await handle.result;
            if (token !== generation) return;
            job = null;
            if (result.status === 'failed')
              throw new Error(JOB_MESSAGES[result.error.code]);
            if (result.status === 'cancelled')
              throw new Error('Batch slicing was cancelled.');
            regions = result.output;
          } else {
            const result = gridRects(asset, toGridSpec(grid));
            if (!result.ok) throw new Error(`Grid does not fit ${asset.name}.`);
            regions = result.rects;
          }
          if (method !== 'auto' && grid.skipEmpty) {
            const buffer = await sourcePixels(id);
            if (token !== generation) return;
            regions = regions.filter((rect) => !isEmptyRegion(buffer, rect));
          }
          if (inputs.length + regions.length > 4096)
            throw new Error('Batch slicing is limited to 4096 frames.');
          inputs.push(
            ...regions.map((sourceRect) => ({ sourceAssetId: id, sourceRect })),
          );
        }
        if (token !== generation) return;
        dispatch({ type: 'task', task: { kind: 'applying' } });
        await commands.create(inputs, 'Batch slice images');
        if (token === generation) {
          dispatch({
            type: 'applied',
            count: inputs.length,
            assetName: `${ids.length} images`,
          });
          toast.success(
            `Created ${inputs.length} ${inputs.length === 1 ? 'frame' : 'frames'} from ${ids.length} images.`,
          );
        }
      } catch (error) {
        if (token === generation) {
          const text = errorText(error, 'Batch slicing failed.');
          dispatch({ type: 'fail', text });
          toast.error(text);
        }
      } finally {
        decoded = null;
      }
    },
    setAuto(patch: Partial<AutoParams>) {
      dispatch({ type: 'auto', patch });
    },
    detect,
    cancel() {
      // A committed history write cannot be cancelled midway. Keep its result
      // observable instead of orphaning the generation and locking the draft.
      if (store.getState().task.kind === 'applying') return;
      restart();
      dispatch({ type: 'task', task: { kind: 'idle' } });
    },
    apply,
    add: (rect: Rect) => editing({ type: 'add', rect }),
    change: (index: number, rect: Rect) =>
      editing({ type: 'change', index, rect }),
    remove: (index: number) => editing({ type: 'remove', index }),
    select: (index: number | null) => dispatch({ type: 'select', index }),
    /** Leaving the Slicer: free decoded pixels. A running detection finishes. */
    suspend() {
      decoded = null;
    },
  };
}

export type Slicer = ReturnType<typeof createSlicer>;

// Keyed by the workspace's session store, which lives exactly as long as the
// mounted project, so the draft survives mode switches but not the workspace.
const slicers = new WeakMap<Workspace['session'], Slicer>();

export function useSlicer(): Slicer {
  const workspace = useWorkspace();
  let slicer = slicers.get(workspace.session);
  if (!slicer) {
    slicer = createSlicer(workspace);
    slicers.set(workspace.session, slicer);
  }
  return slicer;
}

/** Each region's 1-based frame number: its position in Apply's reading order. */
export function useRegionLabels(): number[] {
  const regions = useSlicerDraft((draft) => draft.regions);
  return useMemo(() => {
    const labels: number[] = [];
    readingOrder(regions).forEach((index, position) => {
      labels[index] = position + 1;
    });
    return labels;
  }, [regions]);
}

export function useSlicerDraft<T>(selector: (draft: SlicerDraft) => T): T {
  return useStore(useSlicer().store, selector);
}
