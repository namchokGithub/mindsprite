import { removeBackground } from '../image/remove-background';
import {
  throwIfAborted,
  type KernelOptions,
  type RgbaBuffer,
} from '../image/rgba-buffer';
import type { Rect } from '../models/frame';

export interface AutoSliceParams {
  /** Detect the most common opaque corner color, then ignore edge-connected background. */
  solidBackground?: boolean;
  backgroundTolerance?: number;
  /** Pixels with alpha above this are solid. Default 0. */
  alphaThreshold?: number;
  /** Drop regions with fewer solid pixels than this, after merging. Default 1. */
  minArea?: number;
  /**
   * Merge regions whose bounding boxes are at most this many empty pixels
   * apart. Overlapping or edge-touching boxes always merge, so returned
   * rects never overlap. Default 0.
   */
  mergeDistance?: number;
}

interface Region extends Rect {
  area: number;
}

const ROW_CHECK_INTERVAL = 64;
const CHECK_INTERVAL = 1 << 14;
const BUCKET_SIZE = 32;

/**
 * Finds sprites as 8-connected components of solid pixels. Returns their
 * bounding boxes ordered by top, then left.
 *
 * Labels runs of solid pixels per row and unions runs that touch the previous
 * row, so memory scales with run count rather than pixel count.
 */
export function autoSlice(
  buffer: RgbaBuffer,
  params: AutoSliceParams = {},
  options?: KernelOptions,
): Rect[] {
  const { alphaThreshold = 0, minArea = 1, mergeDistance = 0 } = params;
  const { width, height } = buffer;
  if (params.solidBackground) {
    const corners = [0, width - 1, (height - 1) * width, width * height - 1];
    const tolerance = params.backgroundTolerance ?? 0;
    const opaque = corners.filter((pixel) => buffer.data[pixel * 4 + 3]! > 0);
    if (opaque.length) {
      const score = (p: number) =>
        opaque.filter((q) =>
          [0, 1, 2].every(
            (c) =>
              Math.abs(buffer.data[p * 4 + c]! - buffer.data[q * 4 + c]!) <=
              tolerance,
          ),
        ).length;
      const chosen = opaque.reduce(
        (best, p) => (score(p) > score(best) ? p : best),
        opaque[0]!,
      );
      const start = chosen * 4;
      buffer = removeBackground(
        buffer,
        {
          color: [
            buffer.data[start]!,
            buffer.data[start + 1]!,
            buffer.data[start + 2]!,
          ],
          tolerance,
          mode: 'contiguous',
        },
        options,
      );
    }
  }
  const { data } = buffer;
  const runX0: number[] = [];
  const runX1: number[] = [];
  const runY: number[] = [];
  const parent: number[] = [];
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };

  let previousStart = 0;
  let previousEnd = 0;
  for (let y = 0; y < height; y++) {
    if (y % ROW_CHECK_INTERVAL === 0) {
      throwIfAborted(options);
      options?.onProgress?.((0.9 * y) / height);
    }
    const rowStart = runX0.length;
    let scan = previousStart;
    let x = 0;
    while (x < width) {
      if (data[(y * width + x) * 4 + 3]! <= alphaThreshold) {
        x++;
        continue;
      }
      const start = x;
      while (x < width && data[(y * width + x) * 4 + 3]! > alphaThreshold) x++;
      const run = runX0.length;
      runX0.push(start);
      runX1.push(x - 1);
      runY.push(y);
      parent.push(run);
      // 8-connectivity: a previous-row run touches if it spans [start-1, x].
      // Runs are sorted by x, so skipped runs stay skipped for later runs.
      while (scan < previousEnd && runX1[scan]! < start - 1) scan++;
      for (let p = scan; p < previousEnd; p++) {
        if (runX0[p]! > x) break;
        const a = find(p);
        const b = find(run);
        if (a !== b) parent[b] = a;
      }
    }
    previousStart = rowStart;
    previousEnd = runX0.length;
  }

  const byRoot = new Map<number, Region>();
  for (let i = 0; i < runX0.length; i++) {
    const root = find(i);
    const x0 = runX0[i]!;
    const x1 = runX1[i]!;
    const y = runY[i]!;
    const region = byRoot.get(root);
    if (!region) {
      byRoot.set(root, {
        x: x0,
        y,
        width: x1 - x0 + 1,
        height: 1,
        area: x1 - x0 + 1,
      });
    } else {
      expand(region, {
        x: x0,
        y,
        width: x1 - x0 + 1,
        height: 1,
        area: x1 - x0 + 1,
      });
    }
  }

  const regions = mergeNearby([...byRoot.values()], mergeDistance, options);
  options?.onProgress?.(1);
  return regions
    .filter((region) => region.area >= minArea)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map(({ x, y, width: w, height: h }) => ({ x, y, width: w, height: h }));
}

/**
 * Repeats union passes until no two boxes are within `distance`, since a
 * merged box can reach boxes neither part reached alone. Each pass buckets
 * boxes on a coarse grid so only boxes sharing a bucket are compared; a 1-D
 * sweep degrades to O(n²) on dense speckle.
 */
function mergeNearby(
  regions: Region[],
  distance: number,
  options: KernelOptions | undefined,
): Region[] {
  for (;;) {
    throwIfAborted(options);
    const parent = regions.map((_, i) => i);
    const find = (i: number): number => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
      return i;
    };
    // Pixel spans [x, x + width + distance] intersect exactly when the gap
    // between two boxes is <= distance, so near boxes always share a bucket.
    const buckets = new Map<number, number[]>();
    const stride = 1 << 16;
    let merged = false;
    regions.forEach((region, i) => {
      if (i % CHECK_INTERVAL === 0) throwIfAborted(options);
      const bx1 = Math.floor(
        (region.x + region.width + distance) / BUCKET_SIZE,
      );
      const by1 = Math.floor(
        (region.y + region.height + distance) / BUCKET_SIZE,
      );
      for (let by = Math.floor(region.y / BUCKET_SIZE); by <= by1; by++) {
        for (let bx = Math.floor(region.x / BUCKET_SIZE); bx <= bx1; bx++) {
          const key = by * stride + bx;
          const bucket = buckets.get(key);
          if (!bucket) {
            buckets.set(key, [i]);
            continue;
          }
          for (const j of bucket) {
            if (!isNear(region, regions[j]!, distance)) continue;
            const a = find(i);
            const b = find(j);
            if (a !== b) {
              parent[b] = a;
              merged = true;
            }
          }
          bucket.push(i);
        }
      }
    });
    if (!merged) return regions;

    const byRoot = new Map<number, Region>();
    regions.forEach((region, i) => {
      const root = find(i);
      const target = byRoot.get(root);
      if (target) expand(target, region);
      else byRoot.set(root, { ...region });
    });
    regions = [...byRoot.values()];
  }
}

function isNear(a: Rect, b: Rect, distance: number): boolean {
  return (
    Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width)) <= distance &&
    Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height)) <= distance
  );
}

function expand(target: Region, other: Region): void {
  const right = Math.max(target.x + target.width, other.x + other.width);
  const bottom = Math.max(target.y + target.height, other.y + other.height);
  target.x = Math.min(target.x, other.x);
  target.y = Math.min(target.y, other.y);
  target.width = right - target.x;
  target.height = bottom - target.y;
  target.area += other.area;
}
