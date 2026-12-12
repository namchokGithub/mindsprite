import type { Frame } from '../../core/models/frame';
import { createPixelJobs } from '../../infrastructure/workers/pixel-jobs';
import type { RunOptions } from '../../infrastructure/workers/job-manager';
import type { Result } from '../../infrastructure/workers/protocol';

/**
 * Pixel jobs for one mounted workspace. Looks up each frame's source Blob
 * itself. `dispose` stops work and frees bitmaps; later calls start a fresh
 * worker, so a StrictMode remount keeps working.
 */
export function createWorkspacePixels(
  loadSource: (assetId: string) => Promise<Blob | undefined>,
) {
  const jobs = createPixelJobs();
  const sources = new Map<string, Promise<Blob>>();
  interface Subscriber {
    finish: (result: Result<ImageBitmap>) => void;
    onProgress?: (fraction: number) => void;
  }
  interface PendingFrame {
    controller: AbortController;
    subscribers: Set<Subscriber>;
  }
  const pending = new Map<string, PendingFrame>();

  function sourceBlob(assetId: string): Promise<Blob> {
    let blob = sources.get(assetId);
    if (!blob) {
      blob = loadSource(assetId).then((found) => {
        if (!found) throw new Error('The source image is no longer available.');
        return found;
      });
      blob.catch(() => sources.delete(assetId));
      sources.set(assetId, blob);
    }
    return blob;
  }

  async function renderShared(
    frame: Frame,
    request: PendingFrame,
  ): Promise<Result<ImageBitmap>> {
    try {
      const source = await sourceBlob(frame.sourceAssetId);
      if (request.controller.signal.aborted) return { status: 'cancelled' };
      return await jobs.renderFrame(frame, source, {
        signal: request.controller.signal,
        onProgress: (fraction) => {
          for (const subscriber of request.subscribers)
            subscriber.onProgress?.(fraction);
        },
      });
    } catch (error) {
      return {
        status: 'failed',
        error: {
          code: 'job-failed',
          message:
            error instanceof Error
              ? error.message
              : 'Could not render the image.',
        },
      };
    }
  }

  function renderFrame(
    frame: Frame,
    options?: RunOptions,
  ): Promise<Result<ImageBitmap>> {
    const signal = options?.signal;
    if (signal?.aborted) return Promise.resolve({ status: 'cancelled' });
    const cached = jobs.peekFrame(frame);
    if (cached) return Promise.resolve({ status: 'done', output: cached });
    const key = JSON.stringify([
      frame.sourceAssetId,
      frame.sourceRect,
      frame.edits,
      frame.placement,
    ]);
    let request = pending.get(key);
    if (!request) {
      request = { controller: new AbortController(), subscribers: new Set() };
      pending.set(key, request);
      const shared = request;
      void renderShared(frame, shared).then((result) => {
        if (pending.get(key) === shared) pending.delete(key);
        for (const subscriber of [...shared.subscribers])
          subscriber.finish(result);
      });
    }
    const shared = request;
    return new Promise((resolve) => {
      const subscriber: Subscriber = {
        onProgress: options?.onProgress,
        finish: (result) => {
          signal?.removeEventListener('abort', cancel);
          shared.subscribers.delete(subscriber);
          resolve(result);
        },
      };
      const cancel = () => {
        subscriber.finish({ status: 'cancelled' });
        if (!shared.subscribers.size) {
          if (pending.get(key) === shared) pending.delete(key);
          shared.controller.abort();
        }
      };
      shared.subscribers.add(subscriber);
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }

  return {
    run: jobs.run,
    peekFrame: jobs.peekFrame,
    sourceBlob,
    /** Borrowed bitmap: draw it now, request it again for the next draw. */
    renderFrame,
    dispose() {
      for (const request of pending.values()) {
        for (const subscriber of [...request.subscribers])
          subscriber.finish({ status: 'cancelled' });
        request.controller.abort();
      }
      pending.clear();
      jobs.dispose();
      sources.clear();
    },
  };
}

export type WorkspacePixels = ReturnType<typeof createWorkspacePixels>;
