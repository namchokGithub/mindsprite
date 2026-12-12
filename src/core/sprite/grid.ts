import type { RgbaBuffer } from '../image/rgba-buffer';
import type { Rect } from '../models/frame';

/**
 * Grid slicing parameters. `margin` insets all four image edges; `spacing` is
 * the gap between neighbouring cells. Both default to 0 and use the same
 * value on both axes (Tiled's tileset convention).
 */
export type GridSpec = (
  | { mode: 'count'; rows: number; columns: number }
  | { mode: 'cell'; cellWidth: number; cellHeight: number }
) & { margin?: number; spacing?: number };

export type GridError =
  | 'invalid-image-size'
  | 'invalid-count'
  | 'invalid-cell-size'
  | 'invalid-margin'
  | 'invalid-spacing'
  | 'no-cells-fit';

export type GridResult =
  | {
      ok: true;
      rects: Rect[];
      rows: number;
      columns: number;
      /** Unused pixels at the right/bottom edge (inside the margin). */
      remainder: { width: number; height: number };
    }
  | { ok: false; error: GridError };

/**
 * Cells in row-major order.
 * - `count`: cell size is floor(usable / count); leftover pixels form the
 *   right/bottom remainder and are not sliced.
 * - `cell`: as many whole cells as fit; a partial trailing cell is dropped and
 *   becomes the remainder.
 */
export function gridRects(
  image: { width: number; height: number },
  spec: GridSpec,
): GridResult {
  const margin = spec.margin ?? 0;
  const spacing = spec.spacing ?? 0;
  if (!isWhole(image.width, 1) || !isWhole(image.height, 1)) {
    return { ok: false, error: 'invalid-image-size' };
  }
  if (!isWhole(margin, 0)) return { ok: false, error: 'invalid-margin' };
  if (!isWhole(spacing, 0)) return { ok: false, error: 'invalid-spacing' };

  const usableWidth = image.width - 2 * margin;
  const usableHeight = image.height - 2 * margin;
  let columns: number;
  let rows: number;
  let cellWidth: number;
  let cellHeight: number;
  if (spec.mode === 'count') {
    if (!isWhole(spec.columns, 1) || !isWhole(spec.rows, 1)) {
      return { ok: false, error: 'invalid-count' };
    }
    columns = spec.columns;
    rows = spec.rows;
    cellWidth = Math.floor((usableWidth - (columns - 1) * spacing) / columns);
    cellHeight = Math.floor((usableHeight - (rows - 1) * spacing) / rows);
  } else {
    if (!isWhole(spec.cellWidth, 1) || !isWhole(spec.cellHeight, 1)) {
      return { ok: false, error: 'invalid-cell-size' };
    }
    cellWidth = spec.cellWidth;
    cellHeight = spec.cellHeight;
    columns = Math.floor((usableWidth + spacing) / (cellWidth + spacing));
    rows = Math.floor((usableHeight + spacing) / (cellHeight + spacing));
  }
  if (cellWidth < 1 || cellHeight < 1 || columns < 1 || rows < 1) {
    return { ok: false, error: 'no-cells-fit' };
  }

  if (rows * columns > 4096) return { ok: false, error: 'invalid-count' };
  const rects: Rect[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      rects.push({
        x: margin + column * (cellWidth + spacing),
        y: margin + row * (cellHeight + spacing),
        width: cellWidth,
        height: cellHeight,
      });
    }
  }
  return {
    ok: true,
    rects,
    rows,
    columns,
    remainder: {
      width: usableWidth - columns * cellWidth - (columns - 1) * spacing,
      height: usableHeight - rows * cellHeight - (rows - 1) * spacing,
    },
  };
}

/** True when no pixel inside `rect` (clipped to the buffer) has alpha > threshold. */
export function isEmptyRegion(
  buffer: RgbaBuffer,
  rect: Rect,
  alphaThreshold = 0,
): boolean {
  const x0 = Math.max(rect.x, 0);
  const y0 = Math.max(rect.y, 0);
  const x1 = Math.min(rect.x + rect.width, buffer.width);
  const y1 = Math.min(rect.y + rect.height, buffer.height);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (buffer.data[(y * buffer.width + x) * 4 + 3]! > alphaThreshold) {
        return false;
      }
    }
  }
  return true;
}

function isWhole(value: number, min: number): boolean {
  return Number.isInteger(value) && value >= min;
}
