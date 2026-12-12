import type { LoopMode } from '../models/animation';
export type { LoopMode } from '../models/animation';

export interface PlaybackPosition {
  /** Zero-based sequence position; -1 for an empty sequence. */
  index: number;
  finished: boolean;
}

function validate(frameCount: number, fps: number, mode: LoopMode): void {
  if (!Number.isSafeInteger(frameCount) || frameCount < 0)
    throw new RangeError('Frame count must be a non-negative safe integer.');
  if (!Number.isFinite(fps) || fps < 1 || fps > 60)
    throw new RangeError('FPS must be between 1 and 60.');
  if (mode !== 'loop' && mode !== 'once' && mode !== 'ping-pong')
    throw new RangeError('Unknown playback mode.');
}

function cycleLength(frameCount: number, mode: LoopMode): number {
  return mode === 'ping-pong' && frameCount > 1
    ? 2 * (frameCount - 1)
    : frameCount;
}

/** Correct only rounding noise from converting a frame index to ms and back. */
function elapsedStep(elapsed: number, fps: number): number {
  const position = (elapsed * fps) / 1000;
  const nearest = Math.round(position);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(position)) * 2;
  return Math.abs(position - nearest) <= tolerance
    ? nearest
    : Math.floor(position);
}

/** Duration of one cycle (or the complete sequence in Once mode), in ms. */
export function animationDuration(
  frameCount: number,
  fps: number,
  mode: LoopMode,
): number {
  validate(frameCount, fps, mode);
  return (cycleLength(frameCount, mode) * 1000) / fps;
}

/**
 * Samples elapsed time directly, so a late callback skips missed frames rather
 * than slowing playback. Ping-pong does not repeat either endpoint. Once holds
 * its last frame after that frame's full duration has elapsed.
 */
export function frameAt(
  elapsedMs: number,
  frameCount: number,
  fps: number,
  mode: LoopMode,
): PlaybackPosition {
  validate(frameCount, fps, mode);
  if (frameCount === 0) return { index: -1, finished: true };
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  if (mode === 'once') {
    const step = elapsedStep(elapsed, fps);
    return {
      index: Math.min(step, frameCount - 1),
      finished: elapsed >= (frameCount * 1000) / fps,
    };
  }
  const length = cycleLength(frameCount, mode);
  // Reduce time before multiplication to avoid overflow for large timestamps.
  const duration = (length * 1000) / fps;
  const step = Math.min(length - 1, elapsedStep(elapsed % duration, fps));
  return {
    index: step < frameCount ? step : length - step,
    finished: false,
  };
}
