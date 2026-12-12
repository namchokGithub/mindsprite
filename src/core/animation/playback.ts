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
  durations?: readonly number[],
): number {
  validate(frameCount, fps, mode);
  if (durations) {
    validateDurations(frameCount, durations);
    const forward = durations.reduce((sum, ms) => sum + ms, 0);
    return mode === 'ping-pong' && frameCount > 1
      ? 2 * forward - durations[0]! - durations[frameCount - 1]!
      : forward;
  }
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
  durations?: readonly number[],
): PlaybackPosition {
  validate(frameCount, fps, mode);
  if (frameCount === 0) return { index: -1, finished: true };
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  if (durations) {
    return createPlaybackSampler(frameCount, fps, mode, durations).sample(
      elapsed,
    );
  }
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

/** Validate optional timing at persistence/import boundaries as well as playback. */
export function validateDurations(
  frameCount: number,
  durations?: readonly number[],
): void {
  if (
    durations !== undefined &&
    (!Array.isArray(durations) ||
      durations.length !== frameCount ||
      Array.from(durations).some(
        (ms) => !Number.isSafeInteger(ms) || ms < 1 || ms > 60_000,
      ))
  )
    throw new Error(
      'Frame durations must match the sequence and contain whole milliseconds from 1 to 60000.',
    );
}
/** Compile saved timing once; sampling allocates no arrays and searches in O(log n). */
export function createPlaybackSampler(
  frameCount: number,
  fps: number,
  mode: LoopMode,
  durations?: readonly number[],
): { duration: number; sample: (elapsedMs: number) => PlaybackPosition } {
  validate(frameCount, fps, mode);
  validateDurations(frameCount, durations);
  if (!durations)
    return {
      duration: animationDuration(frameCount, fps, mode),
      sample: (elapsedMs) => frameAt(elapsedMs, frameCount, fps, mode),
    };
  const length = cycleLength(frameCount, mode);
  const ends = new Float64Array(length);
  const indices = new Uint32Array(length);
  let duration = 0;
  for (let step = 0; step < length; step++) {
    const index = step < frameCount ? step : length - step;
    duration += durations[index]!;
    ends[step] = duration;
    indices[step] = index;
  }
  return {
    duration,
    sample(elapsedMs) {
      if (!frameCount) return { index: -1, finished: true };
      const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
      if (mode === 'once' && elapsed >= duration)
        return { index: frameCount - 1, finished: true };
      const time = mode === 'once' ? elapsed : elapsed % duration;
      let low = 0;
      let high = length - 1;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (time < ends[middle]!) high = middle;
        else low = middle + 1;
      }
      return { index: indices[low]!, finished: false };
    },
  };
}
export function frameStart(
  index: number,
  fps: number,
  durations?: readonly number[],
): number {
  return durations
    ? durations.slice(0, index).reduce((sum, ms) => sum + ms, 0)
    : (index * 1000) / fps;
}
