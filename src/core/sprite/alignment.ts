import type { FramePlacement, Rect } from '../models/frame';

export type AlignAnchor = 'center' | 'bottom';

/** A rendered frame's size and its `alphaBounds` (null when fully transparent). */
export interface AlignableFrame {
  width: number;
  height: number;
  bounds: Rect | null;
}

export interface CanvasSize {
  width: number;
  height: number;
}

/** Largest frame width and height, plus `padding` on every side. */
export function normalizedCanvasSize(
  frames: readonly { width: number; height: number }[],
  padding = 0,
): CanvasSize {
  let width = 0;
  let height = 0;
  for (const frame of frames) {
    width = Math.max(width, frame.width);
    height = Math.max(height, frame.height);
  }
  return { width: width + 2 * padding, height: height + 2 * padding };
}

/**
 * Places each frame so its visible pixels share an anchor:
 * - `center`: alpha-bounds centers align with the canvas center.
 * - `bottom`: horizontally centered, alpha-bounds bottoms rest `padding`
 *   pixels above the canvas bottom (a shared baseline for feet).
 * Offsets are whole pixels; odd leftovers round toward top-left. A fully
 * transparent frame aligns by its full rect. `canvas` defaults to
 * `normalizedCanvasSize(frames, padding)`.
 */
export function alignFrames(
  frames: readonly AlignableFrame[],
  anchor: AlignAnchor,
  { padding = 0, canvas }: { padding?: number; canvas?: CanvasSize } = {},
): FramePlacement[] {
  const size = canvas ?? normalizedCanvasSize(frames, padding);
  return frames.map((frame) => {
    const b = frame.bounds ?? {
      x: 0,
      y: 0,
      width: frame.width,
      height: frame.height,
    };
    const offsetX = Math.floor((size.width - b.width) / 2) - b.x;
    const offsetY =
      anchor === 'center'
        ? Math.floor((size.height - b.height) / 2) - b.y
        : size.height - padding - (b.y + b.height);
    return {
      canvasWidth: size.width,
      canvasHeight: size.height,
      offsetX,
      offsetY,
    };
  });
}
