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
  if (durations)
    return playbackEntries(frameCount, fps, mode, durations).reduce(
      (sum, i) => sum + durations[i]!,
      0,
    );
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
    const entries = playbackEntries(frameCount, fps, mode, durations);
    const duration = animationDuration(frameCount, fps, mode, durations);
    if (mode === 'once' && elapsed >= duration)
      return { index: frameCount - 1, finished: true };
    let time = mode === 'once' ? elapsed : elapsed % duration;
    for (const index of entries) {
      if (time < durations[index]!) return { index, finished: false };
      time -= durations[index]!;
    }
    return { index: entries.at(-1)!, finished: false };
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
function playbackEntries(
  count: number,
  fps: number,
  mode: LoopMode,
  durations: readonly number[],
): number[] {
  validate(count, fps, mode);
  validateDurations(count, durations);
  const entries = Array.from({ length: count }, (_, i) => i);
  if (mode === 'ping-pong') for (let i = count - 2; i > 0; i--) entries.push(i);
  return entries;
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
