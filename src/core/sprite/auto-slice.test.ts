// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  KernelAbortedError,
  createRgbaBuffer,
  type RgbaBuffer,
} from '../image/rgba-buffer';
import { autoSlice } from './auto-slice';

/** '#' opaque, '+' alpha 40, anything else transparent. */
function art(rows: string[]): RgbaBuffer {
  const buffer = createRgbaBuffer(rows[0]!.length, rows.length);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const alpha = c === '#' ? 255 : c === '+' ? 40 : 0;
      buffer.data[(y * row.length + x) * 4 + 3] = alpha;
    }),
  );
  return buffer;
}

const rect = (x: number, y: number, width: number, height: number) => ({
  x,
  y,
  width,
  height,
});

describe('autoSlice', () => {
  it('finds separated blobs ordered by top, then left', () => {
    const sheet = art(['.....##', '##...##', '##.....', '.......', '.#.###.']);
    expect(autoSlice(sheet)).toEqual([
      rect(5, 0, 2, 2),
      rect(0, 1, 2, 2),
      rect(1, 4, 1, 1),
      rect(3, 4, 3, 1),
    ]);
  });

  it('joins edge-touching and diagonal-only neighbours (8-connectivity)', () => {
    expect(autoSlice(art(['##..', '.##.', '..#.']))).toEqual([
      rect(0, 0, 3, 3),
    ]);
    expect(autoSlice(art(['#...', '.#..', '..#.', '...#']))).toEqual([
      rect(0, 0, 4, 4),
    ]);
  });

  it('labels U shapes whose arms join only on a later row', () => {
    expect(autoSlice(art(['#.#.#', '#.#.#', '#####']))).toEqual([
      rect(0, 0, 5, 3),
    ]);
  });

  it('drops regions below minArea and ignores pixels at or below the alpha threshold', () => {
    const sheet = art(['###..#', '###...', '......', '++++..']);
    expect(autoSlice(sheet, { minArea: 2 })).toEqual([
      rect(0, 0, 3, 2),
      rect(0, 3, 4, 1),
    ]);
    expect(autoSlice(sheet, { alphaThreshold: 40 })).toEqual([
      rect(0, 0, 3, 2),
      rect(5, 0, 1, 1),
    ]);
  });

  it('merges blobs within mergeDistance empty pixels, chaining merges', () => {
    const sheet = art(['#..#..#', '.......', '.......', '.......', '#......']);
    expect(autoSlice(sheet, { mergeDistance: 1 })).toHaveLength(4);
    expect(autoSlice(sheet, { mergeDistance: 2 })).toEqual([
      rect(0, 0, 7, 1),
      rect(0, 4, 1, 1),
    ]);
    expect(autoSlice(sheet, { mergeDistance: 3 })).toEqual([rect(0, 0, 7, 5)]);
  });

  it("merges a blob nested inside another blob's box", () => {
    const ring = art(['#####', '#...#', '#.#.#', '#...#', '#####']);
    expect(autoSlice(ring)).toEqual([rect(0, 0, 5, 5)]);
  });

  it('returns nothing for a transparent buffer and stops when aborted', () => {
    expect(autoSlice(createRgbaBuffer(3, 3))).toEqual([]);
    expect(() =>
      autoSlice(art(['#']), {}, { signal: { aborted: true } }),
    ).toThrow(KernelAbortedError);
  });
});
