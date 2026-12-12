/**
 * Frames reference an immutable source asset. Pixels are never copied; they are
 * re-rendered from the source Blob by applying `edits` to `sourceRect`.
 */

/** Integer rectangle in source-image pixels. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type RgbColor = readonly [r: number, g: number, b: number];

export type Interpolation = 'nearest' | 'smooth';

export type FrameEdit =
  /** Rectangle relative to the frame as rendered by the preceding edits. */
  | { type: 'crop'; rect: Rect }
  /** Rectangular erasing and recovery in the current frame's coordinates. */
  | { type: 'erase'; rect: Rect }
  | { type: 'restore'; rect: Rect }
  | {
      type: 'resize';
      width: number;
      height: number;
      interpolation: Interpolation;
    }
  /** Clockwise 90° steps only; lossless for pixel art. */
  | { type: 'rotate'; quarterTurns: 1 | 2 | 3 }
  | { type: 'flip'; axis: 'horizontal' | 'vertical' }
  /** Tolerance 0–255 is the maximum per-channel distance from `color`. */
  | {
      type: 'remove-background';
      color: RgbColor;
      tolerance: number;
      mode: 'contiguous' | 'global';
    };

/** Places rendered frame pixels on a normalized canvas. */
export interface FramePlacement {
  canvasWidth: number;
  canvasHeight: number;
  offsetX: number;
  offsetY: number;
}

export interface Frame {
  id: string;
  projectId: string;
  sourceAssetId: string;
  /** Dense 0..n-1 within a project. */
  order: number;
  sourceRect: Rect;
  /** Applied in order; empty means original pixels. */
  edits: FrameEdit[];
  placement: FramePlacement | null;
  /** Normalized anchor on the final canvas; absent means bottom center. */
  pivot?: { x: number; y: number } | null;
  createdAt: number;
}
