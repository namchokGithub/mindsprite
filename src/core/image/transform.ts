import type { Interpolation, Rect } from '../models/frame';
import { createRgbaBuffer, type RgbaBuffer } from './rgba-buffer';

/**
 * Copies `rect` into a new buffer of exactly `rect` size. Parts of the rect
 * outside the input stay transparent, so regions dragged past the image edge
 * keep their requested size.
 */
export function crop(buffer: RgbaBuffer, rect: Rect): RgbaBuffer {
  const out = createRgbaBuffer(rect.width, rect.height);
  const x0 = Math.max(rect.x, 0);
  const y0 = Math.max(rect.y, 0);
  const x1 = Math.min(rect.x + rect.width, buffer.width);
  const y1 = Math.min(rect.y + rect.height, buffer.height);
  if (x1 <= x0 || y1 <= y0) return out;
  for (let y = y0; y < y1; y++) {
    const from = (y * buffer.width + x0) * 4;
    const to = ((y - rect.y) * rect.width + (x0 - rect.x)) * 4;
    out.data.set(buffer.data.subarray(from, from + (x1 - x0) * 4), to);
  }
  return out;
}

/** Reads a frame's `sourceRect` from its source image. Same semantics as `crop`. */
export const extractRect = crop;

export function flip(
  buffer: RgbaBuffer,
  axis: 'horizontal' | 'vertical',
): RgbaBuffer {
  const { width, height, data } = buffer;
  const out = createRgbaBuffer(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = axis === 'horizontal' ? width - 1 - x : x;
      const sy = axis === 'vertical' ? height - 1 - y : y;
      copyPixel(data, (sy * width + sx) * 4, out.data, (y * width + x) * 4);
    }
  }
  return out;
}

/** Rotates clockwise by `quarterTurns` × 90°. Any integer is accepted (mod 4). */
export function rotate90(buffer: RgbaBuffer, quarterTurns: number): RgbaBuffer {
  const turns = ((quarterTurns % 4) + 4) % 4;
  const { width: w, height: h, data } = buffer;
  const out = turns % 2 === 0 ? createRgbaBuffer(w, h) : createRgbaBuffer(h, w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let dx = x;
      let dy = y;
      if (turns === 1) [dx, dy] = [h - 1 - y, x];
      else if (turns === 2) [dx, dy] = [w - 1 - x, h - 1 - y];
      else if (turns === 3) [dx, dy] = [y, w - 1 - x];
      copyPixel(data, (y * w + x) * 4, out.data, (dy * out.width + dx) * 4);
    }
  }
  return out;
}

/**
 * Pixel-center-aligned resize. `nearest` is exact for integer upscales of
 * pixel art. `smooth` is bilinear in premultiplied alpha, so transparent
 * pixels do not bleed their hidden color into edges. Bilinear samples only
 * 2×2 neighbours: downscaling by more than 2× skips source pixels.
 */
export function resize(
  buffer: RgbaBuffer,
  width: number,
  height: number,
  interpolation: Interpolation,
): RgbaBuffer {
  const out = createRgbaBuffer(width, height);
  if (
    width === 0 ||
    height === 0 ||
    buffer.width === 0 ||
    buffer.height === 0
  ) {
    return out;
  }
  return interpolation === 'nearest'
    ? resizeNearest(buffer, out)
    : resizeBilinear(buffer, out);
}

function resizeNearest(src: RgbaBuffer, out: RgbaBuffer): RgbaBuffer {
  const columns = new Int32Array(out.width);
  for (let x = 0; x < out.width; x++) {
    columns[x] = Math.floor(((2 * x + 1) * src.width) / (2 * out.width));
  }
  for (let y = 0; y < out.height; y++) {
    const sy = Math.floor(((2 * y + 1) * src.height) / (2 * out.height));
    for (let x = 0; x < out.width; x++) {
      copyPixel(
        src.data,
        (sy * src.width + columns[x]!) * 4,
        out.data,
        (y * out.width + x) * 4,
      );
    }
  }
  return out;
}

function resizeBilinear(src: RgbaBuffer, out: RgbaBuffer): RgbaBuffer {
  const s = src.data;
  for (let y = 0; y < out.height; y++) {
    const sy = clamp(
      ((y + 0.5) * src.height) / out.height - 0.5,
      0,
      src.height - 1,
    );
    const y0 = Math.floor(sy);
    const y1 = Math.min(y0 + 1, src.height - 1);
    const fy = sy - y0;
    for (let x = 0; x < out.width; x++) {
      const sx = clamp(
        ((x + 0.5) * src.width) / out.width - 0.5,
        0,
        src.width - 1,
      );
      const x0 = Math.floor(sx);
      const x1 = Math.min(x0 + 1, src.width - 1);
      const fx = sx - x0;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k++) {
        const i = ((k < 2 ? y0 : y1) * src.width + (k % 2 === 0 ? x0 : x1)) * 4;
        const weight = (k % 2 === 0 ? 1 - fx : fx) * (k < 2 ? 1 - fy : fy);
        const wa = weight * s[i + 3]!;
        r += s[i]! * wa;
        g += s[i + 1]! * wa;
        b += s[i + 2]! * wa;
        a += wa;
      }
      const o = (y * out.width + x) * 4;
      if (a > 0) {
        out.data[o] = r / a;
        out.data[o + 1] = g / a;
        out.data[o + 2] = b / a;
        out.data[o + 3] = a;
      }
    }
  }
  return out;
}

/** Smallest rect holding every pixel with alpha > `alphaThreshold`; null if none. */
export function alphaBounds(
  buffer: RgbaBuffer,
  alphaThreshold = 0,
): Rect | null {
  const { width, height, data } = buffer;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Crops to `alphaBounds`. A fully transparent buffer trims to 0×0. */
export function trim(buffer: RgbaBuffer, alphaThreshold = 0): RgbaBuffer {
  const bounds = alphaBounds(buffer, alphaThreshold);
  return bounds ? crop(buffer, bounds) : createRgbaBuffer(0, 0);
}

function copyPixel(
  from: Uint8ClampedArray,
  i: number,
  to: Uint8ClampedArray,
  o: number,
): void {
  to[o] = from[i]!;
  to[o + 1] = from[i + 1]!;
  to[o + 2] = from[i + 2]!;
  to[o + 3] = from[i + 3]!;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
