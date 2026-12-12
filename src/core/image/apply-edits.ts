import type { FrameEdit } from '../models/frame';
import { removeBackground } from './remove-background';
import {
  throwIfAborted,
  type KernelOptions,
  type RgbaBuffer,
} from './rgba-buffer';
import { crop, flip, resize, rotate90 } from './transform';

/**
 * Renders a frame's edit stack in order. Each edit sees the output of the
 * previous one. The input buffer is never mutated; an empty stack returns it
 * unchanged. Progress is reported per edit.
 */
export function applyEdits(
  buffer: RgbaBuffer,
  edits: readonly FrameEdit[],
  options?: KernelOptions,
): RgbaBuffer {
  let current = buffer;
  // A parallel, unerased image follows geometry/color edits so Restore remains
  // correct after crops, flips and resizing, without mutating source pixels.
  let baseline = buffer;
  edits.forEach((edit, index) => {
    throwIfAborted(options);
    if (edit.type === 'erase' || edit.type === 'restore') {
      const data = new Uint8ClampedArray(current.data);
      const { x, y, width, height } = edit.rect;
      for (let row = y; row < y + height; row++) {
        throwIfAborted(options);
        for (let column = x; column < x + width; column++) {
          const i = (row * current.width + column) * 4;
          if (edit.type === 'erase') data[i + 3] = 0;
          else data.set(baseline.data.subarray(i, i + 4), i);
        }
      }
      current = { ...current, data };
    } else {
      const shared = current === baseline;
      current = applyEdit(current, edit, options);
      baseline = shared ? current : applyEdit(baseline, edit, options);
    }
    options?.onProgress?.((index + 1) / edits.length);
  });
  if (edits.length === 0) options?.onProgress?.(1);
  return current;
}

function applyEdit(
  buffer: RgbaBuffer,
  edit: Exclude<FrameEdit, { type: 'erase' | 'restore' }>,
  options: KernelOptions | undefined,
): RgbaBuffer {
  switch (edit.type) {
    case 'crop':
      return crop(buffer, edit.rect);
    case 'resize':
      return resize(buffer, edit.width, edit.height, edit.interpolation);
    case 'rotate':
      return rotate90(buffer, edit.quarterTurns);
    case 'flip':
      return flip(buffer, edit.axis);
    case 'remove-background':
      return removeBackground(buffer, edit, { signal: options?.signal });
  }
}
