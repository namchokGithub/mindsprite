// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FramePlacement } from '../models/frame';
import {
  offsetPlacement,
  planAlignment,
  type MeasuredFrame,
} from './alignment-plan';

// Four 16x24 frames whose sprite sits at different heights, plus a wider one.
const frames: MeasuredFrame[] = [
  {
    id: 'a',
    width: 16,
    height: 24,
    bounds: { x: 4, y: 2, width: 8, height: 10 },
  },
  {
    id: 'b',
    width: 16,
    height: 24,
    bounds: { x: 4, y: 8, width: 8, height: 10 },
  },
  {
    id: 'c',
    width: 16,
    height: 24,
    bounds: { x: 3, y: 13, width: 9, height: 11 },
  },
  {
    id: 'd',
    width: 16,
    height: 24,
    bounds: { x: 5, y: 5, width: 6, height: 6 },
  },
  { id: 'wide', width: 40, height: 10, bounds: null },
];
const all = new Set(frames.map((frame) => frame.id));
const byId = new Map(frames.map((frame) => [frame.id, frame]));

/** Where the visible pixels of `id` land on the canvas. */
function visible(id: string, placement: FramePlacement) {
  const frame = byId.get(id)!;
  const b = frame.bounds ?? {
    x: 0,
    y: 0,
    width: frame.width,
    height: frame.height,
  };
  return {
    left: placement.offsetX + b.x,
    right: placement.offsetX + b.x + b.width,
    top: placement.offsetY + b.y,
    bottom: placement.offsetY + b.y + b.height,
  };
}

describe('planAlignment', () => {
  it('bottom-aligns every target to one baseline above the padding', () => {
    const { canvas, placements } = planAlignment(frames, all, 'bottom', {
      kind: 'auto',
      padding: 2,
    });
    expect(canvas).toEqual({ width: 44, height: 28 });
    for (const [id, placement] of placements) {
      expect(placement.canvasWidth).toBe(44);
      expect(placement.canvasHeight).toBe(28);
      expect(visible(id, placement).bottom).toBe(26);
    }
  });

  it('centers visible pixels on a custom canvas', () => {
    const targets = new Set(['a', 'b', 'd']);
    const { canvas, placements } = planAlignment(frames, targets, 'center', {
      kind: 'custom',
      width: 32,
      height: 32,
    });
    expect(canvas).toEqual({ width: 32, height: 32 });
    expect([...placements.keys()]).toEqual(['a', 'b', 'd']);
    for (const [id, placement] of placements) {
      const box = visible(id, placement);
      expect(box.left + box.right).toBe(32);
      expect(box.top + box.bottom).toBe(32);
    }
  });

  it('sizes an auto canvas from all measured frames, not only targets', () => {
    const { placements } = planAlignment(frames, new Set(['b']), 'bottom', {
      kind: 'auto',
      padding: 0,
    });
    expect(placements.size).toBe(1);
    const placement = placements.get('b')!;
    expect([placement.canvasWidth, placement.canvasHeight]).toEqual([40, 24]);
    expect(visible('b', placement).bottom).toBe(24);
  });

  it('skips target ids that were not measured', () => {
    const { placements } = planAlignment(
      frames,
      new Set(['a', 'gone']),
      'center',
      {
        kind: 'auto',
        padding: 0,
      },
    );
    expect([...placements.keys()]).toEqual(['a']);
  });
});

describe('offsetPlacement', () => {
  it('keeps the existing canvas and replaces the offset', () => {
    const current = {
      canvasWidth: 30,
      canvasHeight: 40,
      offsetX: 1,
      offsetY: 2,
    };
    expect(offsetPlacement(current, { width: 8, height: 8 }, -3, 7)).toEqual({
      canvasWidth: 30,
      canvasHeight: 40,
      offsetX: -3,
      offsetY: 7,
    });
  });

  it('uses the rendered size as canvas for an unplaced frame', () => {
    expect(offsetPlacement(null, { width: 16, height: 24 }, 2, -1)).toEqual({
      canvasWidth: 16,
      canvasHeight: 24,
      offsetX: 2,
      offsetY: -1,
    });
  });
});
