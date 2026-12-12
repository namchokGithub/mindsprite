// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FramePlacement } from '../models/frame';
import {
  alignFrames,
  normalizedCanvasSize,
  type AlignableFrame,
} from './alignment';

const frames: AlignableFrame[] = [
  { width: 10, height: 12, bounds: { x: 2, y: 1, width: 4, height: 8 } },
  { width: 8, height: 16, bounds: { x: 0, y: 5, width: 6, height: 10 } },
  { width: 6, height: 6, bounds: null },
];

/** Where each frame's visible box lands on the canvas. */
function placedBounds(placement: FramePlacement, frame: AlignableFrame) {
  const b = frame.bounds ?? {
    x: 0,
    y: 0,
    width: frame.width,
    height: frame.height,
  };
  return {
    left: placement.offsetX + b.x,
    top: placement.offsetY + b.y,
    right: placement.offsetX + b.x + b.width,
    bottom: placement.offsetY + b.y + b.height,
  };
}

describe('normalizedCanvasSize', () => {
  it('uses the largest frame dimensions plus padding on each side', () => {
    expect(normalizedCanvasSize(frames)).toEqual({ width: 10, height: 16 });
    expect(normalizedCanvasSize(frames, 2)).toEqual({ width: 14, height: 20 });
  });
});

describe('alignFrames', () => {
  it('center: visible boxes share a center within one pixel', () => {
    const placements = alignFrames(frames, 'center');
    placements.forEach((placement, i) => {
      expect(placement).toMatchObject({ canvasWidth: 10, canvasHeight: 16 });
      const box = placedBounds(placement, frames[i]!);
      expect(Math.abs(box.left + box.right - 10)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.top + box.bottom - 16)).toBeLessThanOrEqual(1);
    });
  });

  it('bottom: visible boxes share a baseline above the padding', () => {
    const placements = alignFrames(frames, 'bottom', { padding: 2 });
    placements.forEach((placement, i) => {
      expect(placement).toMatchObject({ canvasWidth: 14, canvasHeight: 20 });
      const box = placedBounds(placement, frames[i]!);
      expect(box.bottom).toBe(18);
      expect(box.top).toBeGreaterThanOrEqual(2);
      expect(Math.abs(box.left + box.right - 14)).toBeLessThanOrEqual(1);
    });
  });

  it('honours an explicit canvas size', () => {
    const [placement] = alignFrames([frames[0]!], 'bottom', {
      canvas: { width: 32, height: 32 },
    });
    expect(placement).toEqual({
      canvasWidth: 32,
      canvasHeight: 32,
      offsetX: 12,
      offsetY: 23,
    });
  });
});
