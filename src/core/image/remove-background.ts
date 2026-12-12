import type { RgbColor } from '../models/frame';
import {
  throwIfAborted,
  type KernelOptions,
  type RgbaBuffer,
} from './rgba-buffer';

export interface RemoveBackgroundParams {
  color: RgbColor;
  /** Maximum per-channel distance from `color`, 0–255. */
  tolerance: number;
  /**
   * `global` clears every matching pixel. `contiguous` flood-fills
   * (4-connected, so 1px diagonal outlines hold) from matching edge pixels.
   */
  mode: 'contiguous' | 'global';
}

const CHECK_INTERVAL = 1 << 16;

/**
 * Returns a copy where background pixels have alpha 0 (RGB kept). A pixel
 * matches when its RGB is within tolerance of `color` or it is already fully
 * transparent, so a contiguous fill crosses existing transparent areas.
 */
export function removeBackground(
  buffer: RgbaBuffer,
  { color, tolerance, mode }: RemoveBackgroundParams,
  options?: KernelOptions,
): RgbaBuffer {
  const { width, height } = buffer;
  const src = buffer.data;
  const data = src.slice();
  const total = width * height;
  const [cr, cg, cb] = color;
  const matches = (p: number): boolean => {
    const i = p * 4;
    return (
      src[i + 3] === 0 ||
      (Math.abs(src[i]! - cr) <= tolerance &&
        Math.abs(src[i + 1]! - cg) <= tolerance &&
        Math.abs(src[i + 2]! - cb) <= tolerance)
    );
  };
  const report = (done: number) => {
    throwIfAborted(options);
    options?.onProgress?.(done / total);
  };

  if (total === 0) {
    options?.onProgress?.(1);
    return { width, height, data };
  }
  if (mode === 'global') {
    for (let p = 0; p < total; p++) {
      if (p % CHECK_INTERVAL === 0) report(p);
      if (matches(p)) data[p * 4 + 3] = 0;
    }
    options?.onProgress?.(1);
    return { width, height, data };
  }

  // Visited is marked on push, so the stack never exceeds `total` entries.
  const visited = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const push = (p: number) => {
    if (!visited[p] && matches(p)) {
      visited[p] = 1;
      stack[top++] = p;
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }
  let processed = 0;
  while (top > 0) {
    if (processed % CHECK_INTERVAL === 0) report(processed);
    processed++;
    const p = stack[--top]!;
    data[p * 4 + 3] = 0;
    const x = p % width;
    if (x > 0) push(p - 1);
    if (x < width - 1) push(p + 1);
    if (p >= width) push(p - width);
    if (p < total - width) push(p + width);
  }
  options?.onProgress?.(1);
  return { width, height, data };
}
