import type { Rect } from '../models/frame';

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * The integer rect spanned by two points, clamped to `bounds`. Null when it
 * covers less than one pixel on either axis.
 */
export function rectFromPoints(
  a: Point,
  b: Point,
  bounds: Bounds,
): Rect | null {
  const x0 = clamp(Math.round(Math.min(a.x, b.x)), 0, bounds.width);
  const x1 = clamp(Math.round(Math.max(a.x, b.x)), 0, bounds.width);
  const y0 = clamp(Math.round(Math.min(a.y, b.y)), 0, bounds.height);
  const y1 = clamp(Math.round(Math.max(a.y, b.y)), 0, bounds.height);
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Snaps a moved rect to whole pixels, keeping its size and staying inside `bounds`. */
export function clampMove(rect: Rect, bounds: Bounds): Rect {
  const width = clamp(Math.round(rect.width), 1, bounds.width);
  const height = clamp(Math.round(rect.height), 1, bounds.height);
  return {
    x: clamp(Math.round(rect.x), 0, bounds.width - width),
    y: clamp(Math.round(rect.y), 0, bounds.height - height),
    width,
    height,
  };
}

/**
 * Snaps a resized rect to whole pixels. Each edge clamps to `bounds` on its
 * own, so dragging one edge past the image never shifts the opposite edge.
 * The rect keeps at least one pixel on each axis.
 */
export function clampResize(rect: Rect, bounds: Bounds): Rect {
  const left = Math.min(rect.x, rect.x + rect.width);
  const top = Math.min(rect.y, rect.y + rect.height);
  const x0 = clamp(Math.round(left), 0, bounds.width - 1);
  const y0 = clamp(Math.round(top), 0, bounds.height - 1);
  const x1 = clamp(
    Math.round(left + Math.abs(rect.width)),
    x0 + 1,
    bounds.width,
  );
  const y1 = clamp(
    Math.round(top + Math.abs(rect.height)),
    y0 + 1,
    bounds.height,
  );
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Indexes of all rects containing `point`, from topmost (last) to bottommost. */
export function regionsAt(rects: readonly Rect[], point: Point): number[] {
  const hits: number[] = [];
  for (let i = rects.length - 1; i >= 0; i--) {
    const rect = rects[i]!;
    if (
      point.x >= rect.x &&
      point.x < rect.x + rect.width &&
      point.y >= rect.y &&
      point.y < rect.y + rect.height
    )
      hits.push(i);
  }
  return hits;
}

/** Index of the topmost (last) rect containing `point`, or -1. */
export function regionAt(rects: readonly Rect[], point: Point): number {
  return regionsAt(rects, point)[0] ?? -1;
}

/**
 * Indexes of `rects` in reading order: rows top to bottom, each row left to
 * right. A rect joins the current row when its vertical centre lies above the
 * bottom of the row's topmost rect, so sprites aligned on a shared baseline
 * stay in one row even when their tops differ.
 */
export function readingOrder(rects: readonly Rect[]): number[] {
  const sorted = rects
    .map((_, i) => i)
    .sort((a, b) => rects[a]!.y - rects[b]!.y || rects[a]!.x - rects[b]!.x);
  const rows: number[][] = [];
  let rowBottom = -Infinity;
  for (const index of sorted) {
    const rect = rects[index]!;
    if (rect.y + rect.height / 2 < rowBottom) rows.at(-1)!.push(index);
    else {
      rows.push([index]);
      rowBottom = rect.y + rect.height;
    }
  }
  return rows.flatMap((row) =>
    row.sort((a, b) => rects[a]!.x - rects[b]!.x || rects[a]!.y - rects[b]!.y),
  );
}

/** Indexes of rects whose interiors overlap another rect. Shared edges do not count. */
export function overlappingRegions(rects: readonly Rect[]): Set<number> {
  const order = rects
    .map((_, i) => i)
    .sort((a, b) => rects[a]!.x - rects[b]!.x);
  const overlapping = new Set<number>();
  for (let i = 0; i < order.length; i++) {
    const a = rects[order[i]!]!;
    for (let j = i + 1; j < order.length; j++) {
      const b = rects[order[j]!]!;
      if (b.x >= a.x + a.width) break;
      if (b.y < a.y + a.height && a.y < b.y + b.height) {
        overlapping.add(order[i]!);
        overlapping.add(order[j]!);
      }
    }
  }
  return overlapping;
}
