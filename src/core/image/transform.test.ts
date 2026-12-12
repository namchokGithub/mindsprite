// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { applyEdits } from './apply-edits';
import { createRgbaBuffer, type RgbaBuffer } from './rgba-buffer';
import { alphaBounds, crop, flip, resize, rotate90, trim } from './transform';

/** Each pixel gets a unique color and alpha so moves are traceable. */
function numbered(width: number, height: number): RgbaBuffer {
  const buffer = createRgbaBuffer(width, height);
  for (let p = 0; p < width * height; p++) {
    buffer.data.set([p, 100 + p, 200 - p, 10 + p * 7], p * 4);
  }
  return buffer;
}

function pixel(buffer: RgbaBuffer, x: number, y: number): number[] {
  const i = (y * buffer.width + x) * 4;
  return [...buffer.data.subarray(i, i + 4)];
}

function snapshot(buffer: RgbaBuffer) {
  return { width: buffer.width, height: buffer.height, data: [...buffer.data] };
}

describe('crop', () => {
  it('copies the rect and leaves out-of-bounds parts transparent', () => {
    const source = numbered(3, 3);
    const before = snapshot(source);
    const out = crop(source, { x: 1, y: 1, width: 3, height: 2 });
    expect(out.width).toBe(3);
    expect(out.height).toBe(2);
    expect(pixel(out, 0, 0)).toEqual(pixel(source, 1, 1));
    expect(pixel(out, 1, 1)).toEqual(pixel(source, 2, 2));
    expect(pixel(out, 2, 0)).toEqual([0, 0, 0, 0]);
    expect(snapshot(source)).toEqual(before);
  });
});

describe('flip and rotate', () => {
  it('flips horizontally and vertically, preserving alpha, and round-trips', () => {
    const source = numbered(3, 2);
    expect(pixel(flip(source, 'horizontal'), 0, 0)).toEqual(
      pixel(source, 2, 0),
    );
    expect(pixel(flip(source, 'vertical'), 0, 0)).toEqual(pixel(source, 0, 1));
    for (const axis of ['horizontal', 'vertical'] as const) {
      expect(snapshot(flip(flip(source, axis), axis))).toEqual(
        snapshot(source),
      );
    }
  });

  it('rotates clockwise and swaps dimensions on odd turns', () => {
    const source = numbered(3, 2);
    const once = rotate90(source, 1);
    expect([once.width, once.height]).toEqual([2, 3]);
    // Clockwise: top-left goes to top-right, bottom-left to top-left.
    expect(pixel(once, 1, 0)).toEqual(pixel(source, 0, 0));
    expect(pixel(once, 0, 0)).toEqual(pixel(source, 0, 1));
    expect(pixel(once, 0, 2)).toEqual(pixel(source, 2, 1));
  });

  it('round-trips rotations and matches a double flip at 180°', () => {
    const source = numbered(3, 2);
    expect(snapshot(rotate90(rotate90(source, 1), 3))).toEqual(
      snapshot(source),
    );
    expect(snapshot(rotate90(source, 4))).toEqual(snapshot(source));
    expect(snapshot(rotate90(source, 2))).toEqual(
      snapshot(flip(flip(source, 'horizontal'), 'vertical')),
    );
    expect(snapshot(rotate90(source, -1))).toEqual(
      snapshot(rotate90(source, 3)),
    );
  });
});

describe('resize', () => {
  it('nearest 2× turns each pixel into an exact 2×2 block', () => {
    const source = numbered(3, 2);
    const out = resize(source, 6, 4, 'nearest');
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 6; x++) {
        expect(pixel(out, x, y)).toEqual(pixel(source, x >> 1, y >> 1));
      }
    }
    expect(snapshot(resize(out, 3, 2, 'nearest'))).toEqual(snapshot(source));
  });

  it('smooth does not bleed hidden color from transparent pixels', () => {
    const source = createRgbaBuffer(2, 1);
    source.data.set([255, 0, 0, 255, 0, 255, 0, 0]);
    const out = resize(source, 4, 1, 'smooth');
    const alphas = [0, 1, 2, 3].map((x) => pixel(out, x, 0)[3]);
    // Coverage falls off toward the transparent pixel; color stays pure red.
    expect(alphas).toEqual([255, 191, 64, 0]);
    for (let x = 0; x < 3; x++) {
      expect(pixel(out, x, 0).slice(0, 3)).toEqual([255, 0, 0]);
    }
  });

  it('smooth keeps a uniform image uniform', () => {
    const source = createRgbaBuffer(3, 3);
    for (let p = 0; p < 9; p++) source.data.set([10, 20, 30, 128], p * 4);
    const out = resize(source, 7, 5, 'smooth');
    for (let p = 0; p < 35; p++) {
      expect([...out.data.subarray(p * 4, p * 4 + 4)]).toEqual([
        10, 20, 30, 128,
      ]);
    }
  });
});

describe('alphaBounds and trim', () => {
  it('bounds visible pixels above the threshold', () => {
    const source = createRgbaBuffer(5, 4);
    source.data[(1 * 5 + 1) * 4 + 3] = 255;
    source.data[(2 * 5 + 3) * 4 + 3] = 40;
    expect(alphaBounds(source)).toEqual({ x: 1, y: 1, width: 3, height: 2 });
    expect(alphaBounds(source, 40)).toEqual({
      x: 1,
      y: 1,
      width: 1,
      height: 1,
    });
    const trimmed = trim(source);
    expect([trimmed.width, trimmed.height]).toEqual([3, 2]);
    expect(pixel(trimmed, 2, 1)[3]).toBe(40);
  });

  it('returns null bounds and a 0×0 trim for a fully transparent buffer', () => {
    const empty = createRgbaBuffer(4, 4);
    expect(alphaBounds(empty)).toBeNull();
    expect([trim(empty).width, trim(empty).height]).toEqual([0, 0]);
  });
});

describe('applyEdits', () => {
  it('applies edits in order without mutating the input', () => {
    const source = numbered(4, 3);
    const before = snapshot(source);
    const out = applyEdits(source, [
      { type: 'crop', rect: { x: 1, y: 0, width: 2, height: 3 } },
      { type: 'rotate', quarterTurns: 1 },
      { type: 'resize', width: 6, height: 4, interpolation: 'nearest' },
    ]);
    const expected = resize(
      rotate90(crop(source, { x: 1, y: 0, width: 2, height: 3 }), 1),
      6,
      4,
      'nearest',
    );
    expect(snapshot(out)).toEqual(snapshot(expected));
    expect(snapshot(source)).toEqual(before);
  });

  it('returns the original pixels for an empty edit stack', () => {
    const source = numbered(2, 2);
    expect(snapshot(applyEdits(source, []))).toEqual(snapshot(source));
  });
});
