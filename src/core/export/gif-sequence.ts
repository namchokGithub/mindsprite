import type { LoopMode } from '../models/animation';
/** One GIF cycle; reverse interiors only so endpoints have one frame duration. */
export function gifSequence(count: number, mode: LoopMode): number[] {
  const forward = Array.from({ length: count }, (_, index) => index);
  return mode === 'ping-pong' && count > 2
    ? [...forward, ...forward.slice(1, -1).reverse()]
    : forward;
}
/** GIF stores centiseconds; cumulative rounding prevents long-run FPS drift. */
export function gifDelay(index: number, fps: number): number {
  return (
    (Math.round(((index + 1) * 100) / fps) - Math.round((index * 100) / fps)) *
    10
  );
}
