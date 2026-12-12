import type { FramePlacement } from '../models/frame';
import {
  alignFrames,
  normalizedCanvasSize,
  type AlignAnchor,
  type AlignableFrame,
  type CanvasSize,
} from './alignment';

/** `auto`: largest measured frame plus `padding` on every side. */
export type CanvasChoice =
  | { kind: 'auto'; padding: number }
  | { kind: 'custom'; width: number; height: number };

export interface MeasuredFrame extends AlignableFrame {
  id: string;
}

export interface AlignmentPlan {
  canvas: CanvasSize;
  placements: Map<string, FramePlacement>;
}

/**
 * Placements for the `targetIds` frames on one shared canvas. An auto canvas
 * is sized from every measured frame, so aligning a subset still matches the
 * canvas the other frames get. Missing target ids are skipped.
 */
export function planAlignment(
  measured: readonly MeasuredFrame[],
  targetIds: ReadonlySet<string>,
  anchor: AlignAnchor,
  choice: CanvasChoice,
): AlignmentPlan {
  const padding = choice.kind === 'auto' ? choice.padding : 0;
  const canvas =
    choice.kind === 'auto'
      ? normalizedCanvasSize(measured, padding)
      : { width: choice.width, height: choice.height };
  const targets = measured.filter((frame) => targetIds.has(frame.id));
  const placed = alignFrames(targets, anchor, { padding, canvas });
  return {
    canvas,
    placements: new Map(
      targets.map((frame, index) => [frame.id, placed[index]!]),
    ),
  };
}

/**
 * Moves a frame to `offsetX`/`offsetY`. A frame without a placement keeps
 * its rendered `size` as its canvas.
 */
export function offsetPlacement(
  current: FramePlacement | null,
  size: CanvasSize,
  offsetX: number,
  offsetY: number,
): FramePlacement {
  return {
    canvasWidth: current?.canvasWidth ?? size.width,
    canvasHeight: current?.canvasHeight ?? size.height,
    offsetX,
    offsetY,
  };
}
