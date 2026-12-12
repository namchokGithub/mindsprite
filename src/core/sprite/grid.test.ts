// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createRgbaBuffer } from '../image/rgba-buffer';
import { gridRects, isEmptyRegion } from './grid';

describe('gridRects', () => {
  it('splits by rows/columns and leaves the remainder at the right/bottom', () => {
    const result = gridRects(
      { width: 10, height: 7 },
      { mode: 'count', rows: 2, columns: 3 },
    );
    expect(result).toEqual({
      ok: true,
      rows: 2,
      columns: 3,
      remainder: { width: 1, height: 1 },
      rects: [
        { x: 0, y: 0, width: 3, height: 3 },
        { x: 3, y: 0, width: 3, height: 3 },
        { x: 6, y: 0, width: 3, height: 3 },
        { x: 0, y: 3, width: 3, height: 3 },
        { x: 3, y: 3, width: 3, height: 3 },
        { x: 6, y: 3, width: 3, height: 3 },
      ],
    });
  });

  it('applies margin on every side and spacing between cells', () => {
    // 1 + 4 + 2 + 4 + 2 + 4 + 1 = 18 wide; one extra pixel is remainder.
    const result = gridRects(
      { width: 19, height: 6 },
      { mode: 'cell', cellWidth: 4, cellHeight: 4, margin: 1, spacing: 2 },
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.rects.map((r) => r.x)).toEqual([1, 7, 13]);
    expect(result.rects.every((r) => r.y === 1)).toBe(true);
    expect(result.remainder).toEqual({ width: 1, height: 0 });
  });

  it('drops a partial trailing cell and allows spacing wider than cells', () => {
    const result = gridRects(
      { width: 13, height: 2 },
      { mode: 'cell', cellWidth: 2, cellHeight: 2, spacing: 5 },
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.rects.map((r) => r.x)).toEqual([0, 7]);
    expect(result.remainder.width).toBe(4);
  });

  it('returns typed errors for invalid parameters', () => {
    const image = { width: 8, height: 8 };
    const errorOf = (spec: Parameters<typeof gridRects>[1], size = image) => {
      const result = gridRects(size, spec);
      return result.ok ? null : result.error;
    };
    expect(errorOf({ mode: 'count', rows: 0, columns: 2 })).toBe(
      'invalid-count',
    );
    expect(errorOf({ mode: 'cell', cellWidth: 1.5, cellHeight: 2 })).toBe(
      'invalid-cell-size',
    );
    expect(
      errorOf({ mode: 'cell', cellWidth: 2, cellHeight: 2, margin: -1 }),
    ).toBe('invalid-margin');
    expect(
      errorOf({ mode: 'cell', cellWidth: 2, cellHeight: 2, spacing: NaN }),
    ).toBe('invalid-spacing');
    expect(errorOf({ mode: 'cell', cellWidth: 9, cellHeight: 2 })).toBe(
      'no-cells-fit',
    );
    expect(errorOf({ mode: 'count', rows: 1, columns: 5, spacing: 1 })).toBe(
      'no-cells-fit',
    );
    expect(
      errorOf({ mode: 'count', rows: 1, columns: 1 }, { width: 0, height: 8 }),
    ).toBe('invalid-image-size');
  });
});

describe('isEmptyRegion', () => {
  it('skips cells whose pixels are all at or below the alpha threshold', () => {
    const sheet = createRgbaBuffer(4, 2);
    sheet.data[(1 * 4 + 0) * 4 + 3] = 255; // cell 0
    sheet.data[(0 * 4 + 3) * 4 + 3] = 10; // cell 1, faint
    const grid = gridRects(sheet, { mode: 'count', rows: 1, columns: 2 });
    if (!grid.ok) throw new Error(grid.error);
    expect(grid.rects.filter((r) => !isEmptyRegion(sheet, r))).toHaveLength(2);
    expect(grid.rects.filter((r) => !isEmptyRegion(sheet, r, 10))).toEqual([
      grid.rects[0],
    ]);
  });
});
