import type { Frame } from '../../core/models/frame';
import { createByteLru } from './byte-lru';
import { canDecodeInWorker, decodeOnMainThread } from './decode';
import { createJobManager, type RunOptions } from './job-manager';
import type { Result } from './protocol';

const DEFAULT_FRAME_CACHE_BYTES = 64 * 1024 * 1024;

function frameKey({ sourceAssetId, sourceRect, edits, placement }: Frame) {
  return JSON.stringify([sourceAssetId, sourceRect, edits, placement]);
}

/**
 * App-facing pixel jobs: one module worker plus a byte-bounded cache of
 * rendered frame bitmaps. Call `dispose` when the owner unmounts.
 */
export function createPixelJobs({
  frameCacheBytes = DEFAULT_FRAME_CACHE_BYTES,
}: { frameCacheBytes?: number } = {}) {
  const manager = createJobManager({
    spawn({ onMessage, onError }) {
      const worker = new Worker(new URL('./pixel.worker.ts', import.meta.url), {
        type: 'module',
        name: 'mindsprite-pixels',
      });
      worker.onmessage = (event) => onMessage(event.data);
      worker.onerror = (event) => {
        event.preventDefault();
        onError(event.message || 'The pixel worker failed to start.');
      };
      worker.onmessageerror = () =>
        onError('A worker message could not be read.');
      return worker;
    },
    decodeOnMainThread: canDecodeInWorker() ? undefined : decodeOnMainThread,
  });
  const frames = createByteLru<ImageBitmap>({
    maxBytes: frameCacheBytes,
    sizeOf: (bitmap) => bitmap.width * bitmap.height * 4,
    dispose: (bitmap) => bitmap.close(),
  });
  let generation = 0;

  /**
   * Renders a frame from its source Blob. The bitmap is borrowed from the
   * cache: draw it now and request it again for the next draw.
   */
  async function renderFrame(
    frame: Frame,
    source: Blob,
    options?: RunOptions,
  ): Promise<Result<ImageBitmap>> {
    if (options?.signal?.aborted) return { status: 'cancelled' };
    const started = generation;
    const cancelled = () => started !== generation || options?.signal?.aborted;
    const { sourceRect, edits, placement } = frame;
    const key = frameKey(frame);
    const cached = frames.get(key);
    if (cached) return { status: 'done', output: cached };
    const result = await manager.run(
      'render-frame',
      {
        source: { kind: 'blob', blob: source },
        frame: { sourceRect, edits, placement },
      },
      options,
    ).result;
    if (cancelled()) return { status: 'cancelled' };
    if (result.status !== 'done') return result;
    const { width, height, data } = result.output;
    if (width === 0 || height === 0) {
      const message = 'The frame renders to an empty image.';
      return { status: 'failed', error: { code: 'job-failed', message } };
    }
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(
        new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height),
      );
    } catch (error) {
      if (cancelled()) return { status: 'cancelled' };
      return {
        status: 'failed',
        error: {
          code: 'job-failed',
          message:
            error instanceof Error
              ? error.message
              : 'The rendered frame could not be prepared for display.',
        },
      };
    }
    if (cancelled()) {
      bitmap.close();
      return { status: 'cancelled' };
    }
    frames.set(key, bitmap);
    return { status: 'done', output: bitmap };
  }

  return {
    run: manager.run,
    renderFrame,
    /** The cached bitmap for a synchronous draw, borrowed like renderFrame's. */
    peekFrame: (frame: Frame): ImageBitmap | undefined =>
      frames.get(frameKey(frame)),
    dispose() {
      generation++;
      manager.dispose();
      frames.clear();
    },
  };
}

export type PixelJobs = ReturnType<typeof createPixelJobs>;
