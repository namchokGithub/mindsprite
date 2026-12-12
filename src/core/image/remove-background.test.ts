// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { removeBackground } from './remove-background';
import {
  KernelAbortedError,
  createRgbaBuffer,
  type RgbaBuffer,
} from './rgba-buffer';

const COLORS: Record<string, number[]> = {
  W: [255, 255, 255, 255],
  w: [250, 247, 255, 255],
  K: [0, 0, 0, 255],
  '.': [9, 9, 9, 0],
};

function art(rows: string[]): RgbaBuffer {
  const buffer = createRgbaBuffer(rows[0]!.length, rows.length);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) =>
      buffer.data.set(COLORS[c]!, (y * row.length + x) * 4),
    ),
  );
  return buffer;
}

/** 'o' opaque, '_' transparent. */
function alphaMap(buffer: RgbaBuffer): string[] {
  const rows: string[] = [];
  for (let y = 0; y < buffer.height; y++) {
    let row = '';
    for (let x = 0; x < buffer.width; x++) {
      row += buffer.data[(y * buffer.width + x) * 4 + 3] === 0 ? '_' : 'o';
    }
    rows.push(row);
  }
  return rows;
}

// A diamond outline whose interior touches the outside only diagonally.
const DIAMOND = ['WWKWW', 'WKWKW', 'KWWWK', 'WKWKW', 'WWKWW'];
const white = [255, 255, 255] as const;

describe('removeBackground', () => {
  it('contiguous clears only edge-connected background and holds diagonal outlines', () => {
    const source = art(DIAMOND);
    const out = removeBackground(source, {
      color: white,
      tolerance: 0,
      mode: 'contiguous',
    });
    expect(alphaMap(out)).toEqual([
      '__o__',
      '_ooo_',
      'ooooo',
      '_ooo_',
      '__o__',
    ]);
    expect(alphaMap(source)).toEqual([
      'ooooo',
      'ooooo',
      'ooooo',
      'ooooo',
      'ooooo',
    ]);
  });

  it('global clears every matching pixel, enclosed ones included', () => {
    const out = removeBackground(art(DIAMOND), {
      color: white,
      tolerance: 0,
      mode: 'global',
    });
    expect(alphaMap(out)).toEqual([
      '__o__',
      '_o_o_',
      'o___o',
      '_o_o_',
      '__o__',
    ]);
  });

  it('matches by maximum per-channel distance', () => {
    const source = art(['Ww']);
    const at = (tolerance: number) =>
      alphaMap(
        removeBackground(source, { color: white, tolerance, mode: 'global' }),
      );
    expect(at(7)).toEqual(['_o']);
    expect(at(8)).toEqual(['__']);
  });

  it('flood-fills through already transparent pixels and keeps RGB', () => {
    // The interior W is reachable from the edge only through transparent pixels.
    const source = art(['.KKK', '..WK', 'KKKK']);
    const out = removeBackground(source, {
      color: white,
      tolerance: 0,
      mode: 'contiguous',
    });
    expect(alphaMap(out)).toEqual(['_ooo', '___o', 'oooo']);
    expect([...out.data.subarray(24, 27)]).toEqual([255, 255, 255]);
  });

  it('reports progress ending at 1 and stops when aborted', () => {
    const progress: number[] = [];
    removeBackground(
      art(DIAMOND),
      { color: white, tolerance: 0, mode: 'contiguous' },
      { onProgress: (f) => progress.push(f) },
    );
    expect(progress.at(-1)).toBe(1);
    expect(() =>
      removeBackground(
        art(DIAMOND),
        { color: white, tolerance: 0, mode: 'global' },
        { signal: { aborted: true } },
      ),
    ).toThrow(KernelAbortedError);
  });
});
