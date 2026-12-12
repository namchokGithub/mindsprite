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

  return {
    run: jobs.run,
    peekFrame: jobs.peekFrame,
    sourceBlob,
    /** Borrowed bitmap: draw it now, request it again for the next draw. */
    async renderFrame(
      frame: Frame,
      options?: RunOptions,
    ): Promise<Result<ImageBitmap>> {
      const cached = jobs.peekFrame(frame);
      if (cached) return { status: 'done', output: cached };
      let source: Blob;
      try {
        source = await sourceBlob(frame.sourceAssetId);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Could not read the image.';
        return { status: 'failed', error: { code: 'job-failed', message } };
      }
      if (options?.signal?.aborted) return { status: 'cancelled' };
      return jobs.renderFrame(frame, source, options);
    },
    dispose() {
      jobs.dispose();
      sources.clear();
    },
  };
}

export type WorkspacePixels = ReturnType<typeof createWorkspacePixels>;
