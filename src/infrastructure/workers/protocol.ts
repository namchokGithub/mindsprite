import type { RemoveBackgroundParams } from '../../core/image/remove-background';
import type { RgbaBuffer } from '../../core/image/rgba-buffer';
import type { Frame, Rect } from '../../core/models/frame';
import type { AutoSliceParams } from '../../core/sprite/auto-slice';

/**
 * Source pixels for a job. `blob` is decoded inside the worker. `pixels` is a
 * whole source image decoded on the main thread (fallback when the worker
 * cannot decode); its buffer is transferred, so the sender loses access.
 */
export type PixelSource =
  { kind: 'blob'; blob: Blob } | { kind: 'pixels'; pixels: RgbaBuffer };

export type FrameRender = Pick<Frame, 'sourceRect' | 'edits' | 'placement'>;

/** Every job kind with its input and output. Both sides derive from this table. */
export interface JobTable {
  'auto-slice': {
    input: { source: PixelSource; params: AutoSliceParams };
    output: Rect[];
  };
  'remove-background': {
    input: { source: PixelSource; params: RemoveBackgroundParams };
    output: RgbaBuffer;
  };
  'render-frame': {
    input: { source: PixelSource; frame: FrameRender };
    output: RgbaBuffer;
  };
}

export type JobKind = keyof JobTable;
export type JobInput<K extends JobKind> = JobTable[K]['input'];
export type JobOutput<K extends JobKind> = JobTable[K]['output'];

export type JobErrorCode =
  /** The worker observed cancellation. Callers see `cancelled`, never this. */
  | 'aborted'
  | 'decode-failed'
  | 'job-failed'
  /** The worker died or a message could not be cloned. */
  | 'worker-crashed';

export interface JobError {
  code: JobErrorCode;
  message: string;
}

export type Result<T> =
  | { status: 'done'; output: T }
  | { status: 'failed'; error: JobError }
  | { status: 'cancelled' };

export type JobResult<K extends JobKind> = Result<JobOutput<K>>;

export type RunRequest = {
  [K in JobKind]: { type: 'run'; id: number; kind: K; input: JobInput<K> };
}[JobKind];

export type WorkerRequest = RunRequest | { type: 'cancel'; id: number };

export type WorkerResponse =
  | { type: 'progress'; id: number; fraction: number }
  | { type: 'done'; id: number; output: JobOutput<JobKind> }
  | { type: 'failed'; id: number; error: JobError };

/** Buffers to transfer instead of copy: pixel sources in, pixel buffers out. */
export function transfersOf(value: unknown): Transferable[] {
  const pixels = isRgbaBuffer(value)
    ? value
    : isRecord(value) &&
        isRecord(value.source) &&
        value.source.kind === 'pixels' &&
        isRgbaBuffer(value.source.pixels)
      ? value.source.pixels
      : null;
  return pixels ? [pixels.data.buffer as ArrayBuffer] : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRgbaBuffer(value: unknown): value is RgbaBuffer {
  return isRecord(value) && value.data instanceof Uint8ClampedArray;
}
