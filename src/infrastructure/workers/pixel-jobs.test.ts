// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import type { Frame } from '../../core/models/frame';
import { createPixelJobs } from './pixel-jobs';

const manager = vi.hoisted(() => ({ run: vi.fn(), dispose: vi.fn() }));
vi.mock('./job-manager', () => ({ createJobManager: () => manager }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(['dispose', 'abort'] as const)(
  'closes a late bitmap after %s while preserving a newer cached render',
  async (action) => {
    const frame: Frame = {
      id: 'frame',
      projectId: 'project',
      sourceAssetId: 'source',
      order: 0,
      sourceRect: { x: 0, y: 0, width: 1, height: 1 },
      edits: [],
      placement: null,
      createdAt: 0,
    };
    vi.stubGlobal(
      'ImageData',
      class {
        constructor(
          public data: Uint8ClampedArray,
          public width: number,
          public height: number,
        ) {}
      },
    );
    let finishBitmap!: (bitmap: ImageBitmap) => void;
    const staleBitmap: ImageBitmap = { width: 1, height: 1, close: vi.fn() };
    const freshBitmap: ImageBitmap = { width: 1, height: 1, close: vi.fn() };
    const createBitmap = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<ImageBitmap>((resolve) => {
          finishBitmap = resolve;
        }),
      )
      .mockResolvedValueOnce(freshBitmap);
    vi.stubGlobal('createImageBitmap', createBitmap);
    manager.run.mockReturnValue({
      result: Promise.resolve({
        status: 'done',
        output: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
      }),
    });
    const jobs = createPixelJobs();
    const controller = new AbortController();
    const source = new Blob(['pixels']);
    const stale = jobs.renderFrame(frame, source, {
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(createBitmap).toHaveBeenCalledTimes(1));
    if (action === 'dispose') jobs.dispose();
    else controller.abort();

    expect(await jobs.renderFrame(frame, source)).toEqual({
      status: 'done',
      output: freshBitmap,
    });
    finishBitmap(staleBitmap);
    expect(await stale).toEqual({ status: 'cancelled' });
    expect(staleBitmap.close).toHaveBeenCalledTimes(1);
    expect(jobs.peekFrame(frame)).toBe(freshBitmap);
    expect(freshBitmap.close).not.toHaveBeenCalled();
    jobs.dispose();
    expect(freshBitmap.close).toHaveBeenCalledTimes(1);
  },
);

it('reports bitmap allocation failure as a typed result and permits a retry', async () => {
  const frame: Frame = {
    id: 'f',
    projectId: 'p',
    sourceAssetId: 's',
    order: 0,
    sourceRect: { x: 0, y: 0, width: 1, height: 1 },
    edits: [],
    placement: null,
    createdAt: 0,
  };
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number,
      ) {}
    },
  );
  const bitmap: ImageBitmap = { width: 1, height: 1, close: vi.fn() };
  vi.stubGlobal(
    'createImageBitmap',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('Bitmap memory unavailable'))
      .mockResolvedValueOnce(bitmap),
  );
  manager.run.mockReturnValue({
    result: Promise.resolve({
      status: 'done',
      output: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
    }),
  });
  const jobs = createPixelJobs();
  expect(await jobs.renderFrame(frame, new Blob())).toEqual({
    status: 'failed',
    error: { code: 'job-failed', message: 'Bitmap memory unavailable' },
  });
  expect(await jobs.renderFrame(frame, new Blob())).toEqual({
    status: 'done',
    output: bitmap,
  });
  jobs.dispose();
  expect(bitmap.close).toHaveBeenCalledTimes(1);
});
