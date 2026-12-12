import { applyEdits } from '../../core/image/apply-edits';
import { removeBackground } from '../../core/image/remove-background';
import {
  KernelAbortedError,
  throwIfAborted,
  type KernelOptions,
  type RgbaBuffer,
} from '../../core/image/rgba-buffer';
import { crop, extractRect } from '../../core/image/transform';
import type { Rect } from '../../core/models/frame';
import { autoSlice } from '../../core/sprite/auto-slice';
import { decodeInWorker } from './decode';
import type {
  JobError,
  JobInput,
  JobKind,
  JobOutput,
  PixelSource,
} from './protocol';

type Handler<K extends JobKind> = (
  input: JobInput<K>,
  options: KernelOptions,
) => Promise<JobOutput<K>>;

/** Worker-side job bodies, one per kind. Adding a kind starts in `JobTable`. */
const handlers: { [K in JobKind]: Handler<K> } = {
  'auto-slice': async ({ source, params }, options) =>
    autoSlice(await loadPixels(source, options), params, options),

  'remove-background': async ({ source, params }, options) =>
    removeBackground(await loadPixels(source, options), params, options),

  'render-frame': async ({ source, frame }, options) => {
    const pixels = await loadPixels(source, options, frame.sourceRect);
    const edited = applyEdits(pixels, frame.edits, options);
    const placement = frame.placement;
    // Cropping at the negated offset positions the frame on its canvas.
    return placement
      ? crop(edited, {
          x: -placement.offsetX,
          y: -placement.offsetY,
          width: placement.canvasWidth,
          height: placement.canvasHeight,
        })
      : edited;
  },
};

export function runJob<K extends JobKind>(
  kind: K,
  input: JobInput<K>,
  options: KernelOptions,
): Promise<JobOutput<K>> {
  return handlers[kind](input, options);
}

class DecodeError extends Error {}

async function loadPixels(
  source: PixelSource,
  options: KernelOptions,
  rect?: Rect,
): Promise<RgbaBuffer> {
  let pixels: RgbaBuffer;
  if (source.kind === 'pixels') {
    pixels = rect ? extractRect(source.pixels, rect) : source.pixels;
  } else {
    try {
      pixels = await decodeInWorker(source.blob, rect);
    } catch {
      throw new DecodeError(
        'The image could not be decoded. It may be damaged or unsupported by this browser.',
      );
    }
  }
  throwIfAborted(options);
  return pixels;
}

export function toJobError(error: unknown): JobError {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof KernelAbortedError) return { code: 'aborted', message };
  if (error instanceof DecodeError) return { code: 'decode-failed', message };
  return { code: 'job-failed', message };
}
