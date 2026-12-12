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
  edits.forEach((edit, index) => {
    throwIfAborted(options);
    current = applyEdit(current, edit, options);
    options?.onProgress?.((index + 1) / edits.length);
  });
  if (edits.length === 0) options?.onProgress?.(1);
  return current;
}

function applyEdit(
  buffer: RgbaBuffer,
  edit: FrameEdit,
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
