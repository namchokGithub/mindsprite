import { describe, expect, it } from 'vitest';
import {
  clampMove,
  clampResize,
  overlappingRegions,
  readingOrder,
  rectFromPoints,
  regionAt,
} from './regions';

const bounds = { width: 64, height: 32 };

describe('rectFromPoints', () => {
  it('normalizes any drag direction and snaps to whole pixels', () => {
    expect(
      rectFromPoints({ x: 10.6, y: 20.4 }, { x: 2.2, y: 4.5 }, bounds),
    ).toEqual({ x: 2, y: 5, width: 9, height: 15 });
  });

  it('clamps to the image', () => {
    expect(
      rectFromPoints({ x: -5, y: -5 }, { x: 100, y: 100 }, bounds),
    ).toEqual({ x: 0, y: 0, width: 64, height: 32 });
  });

  it('returns null for a click or a drag thinner than a pixel', () => {
    expect(
      rectFromPoints({ x: 3, y: 3 }, { x: 3.2, y: 20 }, bounds),
    ).toBeNull();
    expect(
      rectFromPoints({ x: 70, y: 0 }, { x: 90, y: 10 }, bounds),
    ).toBeNull();
  });
});

describe('clampMove', () => {
  it('rounds the position and keeps the size', () => {
    expect(clampMove({ x: 3.4, y: 7.6, width: 8, height: 8 }, bounds)).toEqual({
      x: 3,
      y: 8,
      width: 8,
      height: 8,
    });
  });

  it('stops at each image edge without shrinking', () => {
    expect(clampMove({ x: 60, y: -3, width: 8, height: 8 }, bounds)).toEqual({
      x: 56,
      y: 0,
      width: 8,
      height: 8,
    });
  });
});

describe('clampResize', () => {
  it('clamps each edge on its own', () => {
    expect(clampResize({ x: -4, y: 2, width: 20, height: 40 }, bounds)).toEqual(
      {
        x: 0,
        y: 2,
        width: 16,
        height: 30,
      },
    );
  });

  it('snaps fractional sizes and keeps at least one pixel', () => {
    expect(
      clampResize({ x: 5.2, y: 5, width: 0.1, height: 2.6 }, bounds),
    ).toEqual({ x: 5, y: 5, width: 1, height: 3 });
  });

  it('normalizes a negative size', () => {
    expect(
      clampResize({ x: 10, y: 10, width: -4, height: -2 }, bounds),
    ).toEqual({
      x: 6,
      y: 8,
      width: 4,
      height: 2,
    });
  });
});

describe('regionAt', () => {
  it('finds the topmost rect, with exclusive right and bottom edges', () => {
    const rects = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 5, y: 5, width: 10, height: 10 },
    ];
    expect(regionAt(rects, { x: 6, y: 6 })).toBe(1);
    expect(regionAt(rects, { x: 2, y: 2 })).toBe(0);
    expect(regionAt(rects, { x: 15, y: 15 })).toBe(-1);
  });
});

describe('readingOrder', () => {
  it('orders rows top to bottom and each row left to right', () => {
    const a = { x: 0, y: 0, width: 16, height: 16 };
    const b = { x: 16, y: 0, width: 16, height: 16 };
    const c = { x: 0, y: 16, width: 16, height: 16 };
    const d = { x: 16, y: 16, width: 16, height: 16 };
    expect(readingOrder([d, b, c, a])).toEqual([3, 1, 2, 0]);
  });

  it('keeps baseline-aligned sprites with different tops in one row', () => {
    const tall = { x: 40, y: 0, width: 10, height: 30 };
    const short = { x: 0, y: 18, width: 10, height: 12 };
    const nextRow = { x: 0, y: 34, width: 10, height: 30 };
    expect(readingOrder([nextRow, tall, short])).toEqual([2, 1, 0]);
  });
});

describe('overlappingRegions', () => {
  it('flags overlapping interiors but not shared edges', () => {
    const rects = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 10, y: 0, width: 10, height: 10 },
      { x: 15, y: 5, width: 10, height: 10 },
      { x: 40, y: 0, width: 4, height: 4 },
    ];
    expect([...overlappingRegions(rects)].sort()).toEqual([1, 2]);
  });
});
