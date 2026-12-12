// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import type { Frame } from '../../core/models/frame';
import type { RunOptions } from '../../infrastructure/workers/job-manager';
import type { Result } from '../../infrastructure/workers/protocol';
import { createWorkspacePixels } from './workspace-pixels';

const jobs = vi.hoisted(() => ({
  peekFrame: vi.fn<() => ImageBitmap | undefined>(),
  renderFrame:
    vi.fn<
      (
        frame: Frame,
        source: Blob,
        options?: RunOptions,
      ) => Promise<Result<ImageBitmap>>
    >(),
  run: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock('../../infrastructure/workers/pixel-jobs', () => ({
  createPixelJobs: () => jobs,
}));

const frame: Frame = {
  id: 'frame',
  projectId: 'project',
  sourceAssetId: 'source',
  order: 0,
  sourceRect: { x: 0, y: 0, width: 16, height: 16 },
  edits: [],
  placement: null,
  createdAt: 0,
};
const bitmap: ImageBitmap = { width: 16, height: 16, close: vi.fn() };
const done: Result<ImageBitmap> = { status: 'done', output: bitmap };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}
beforeEach(() => vi.resetAllMocks());

it('shares rendered content across frame IDs and cancels only the requesting subscriber', async () => {
  const result = deferred<Result<ImageBitmap>>();
  jobs.renderFrame.mockReturnValue(result.promise);
  const load = vi.fn(async () => new Blob(['pixels']));
  const pixels = createWorkspacePixels(load);
  const first = new AbortController();
  const firstProgress = vi.fn();
  const secondProgress = vi.fn();
  const a = pixels.renderFrame(frame, {
    signal: first.signal,
    onProgress: firstProgress,
  });
  const b = pixels.renderFrame(
    { ...frame, id: 'copy', order: 1 },
    { onProgress: secondProgress },
  );
  await vi.waitFor(() => expect(jobs.renderFrame).toHaveBeenCalledTimes(1));
  first.abort();
  expect(await a).toEqual({ status: 'cancelled' });
  const options = jobs.renderFrame.mock.calls[0]![2]!;
  expect(options.signal?.aborted).toBe(false);
  options.onProgress?.(0.5);
  expect(firstProgress).not.toHaveBeenCalled();
  expect(secondProgress).toHaveBeenCalledWith(0.5);
  result.resolve(done);
  expect(await b).toBe(done);
  expect(load).toHaveBeenCalledTimes(1);
  expect(bitmap.close).not.toHaveBeenCalled();
});

it('aborts after the last subscriber leaves and does not remove a newer request', async () => {
  const old = deferred<Result<ImageBitmap>>();
  const next = deferred<Result<ImageBitmap>>();
  jobs.renderFrame
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(next.promise);
  const pixels = createWorkspacePixels(async () => new Blob(['pixels']));
  const controller = new AbortController();
  const a = pixels.renderFrame(frame, { signal: controller.signal });
  await vi.waitFor(() => expect(jobs.renderFrame).toHaveBeenCalledTimes(1));
  controller.abort();
  expect(await a).toEqual({ status: 'cancelled' });
  expect(jobs.renderFrame.mock.calls[0]![2]!.signal?.aborted).toBe(true);
  const b = pixels.renderFrame(frame);
  await vi.waitFor(() => expect(jobs.renderFrame).toHaveBeenCalledTimes(2));
  old.resolve({ status: 'cancelled' });
  await Promise.resolve();
  await Promise.resolve();
  const c = pixels.renderFrame(frame);
  next.resolve(done);
  expect(await b).toBe(done);
  expect(await c).toBe(done);
  expect(jobs.renderFrame).toHaveBeenCalledTimes(2);
});

it('disposes subscribers during source loading and permits a later StrictMode remount', async () => {
  const source = deferred<Blob>();
  const load = vi
    .fn()
    .mockReturnValueOnce(source.promise)
    .mockResolvedValue(new Blob(['new']));
  const pixels = createWorkspacePixels(load);
  const a = pixels.renderFrame(frame);
  pixels.dispose();
  expect(await a).toEqual({ status: 'cancelled' });
  source.resolve(new Blob(['old']));
  await Promise.resolve();
  expect(jobs.renderFrame).not.toHaveBeenCalled();
  const result = deferred<Result<ImageBitmap>>();
  jobs.renderFrame.mockReturnValue(result.promise);
  const b = pixels.renderFrame(frame);
  const c = pixels.renderFrame(frame);
  await vi.waitFor(() => expect(jobs.renderFrame).toHaveBeenCalledTimes(1));
  pixels.dispose();
  expect(await b).toEqual({ status: 'cancelled' });
  expect(await c).toEqual({ status: 'cancelled' });
  expect(jobs.renderFrame.mock.calls[0]![2]!.signal?.aborted).toBe(true);
  expect(jobs.dispose).toHaveBeenCalledTimes(2);
  result.resolve({ status: 'cancelled' });
});

it('bounds retained source blobs and preserves a new load after a disposed request fails', async () => {
  const load = vi.fn(async () => new Blob(['source']));
  const pixels = createWorkspacePixels(load);
  for (let index = 0; index < 17; index++)
    await pixels.sourceBlob(String(index));
  await pixels.sourceBlob('16');
  expect(load).toHaveBeenCalledTimes(17);
  await pixels.sourceBlob('0');
  expect(load).toHaveBeenCalledTimes(18);
  pixels.dispose();
  let rejectOld!: (reason: Error) => void;
  load.mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      rejectOld = reject;
    }),
  );
  const stale = pixels.sourceBlob('x');
  pixels.dispose();
  const fresh = pixels.sourceBlob('x');
  await fresh;
  rejectOld(new Error('old read failed'));
  await expect(stale).rejects.toThrow('old read failed');
  await pixels.sourceBlob('x');
  expect(load).toHaveBeenCalledTimes(20);
  pixels.dispose();
});
