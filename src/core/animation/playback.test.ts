// @vitest-environment node
import { expect, it } from 'vitest';
import { animationDuration, frameAt } from './playback';

it('samples elapsed time at frame boundaries and skips missed callbacks', () => {
  expect(frameAt(0, 3, 10, 'loop')).toEqual({ index: 0, finished: false });
  expect(frameAt(99.99, 3, 10, 'loop').index).toBe(0);
  expect(frameAt(100, 3, 10, 'loop').index).toBe(1);
  expect(frameAt(300, 3, 10, 'loop').index).toBe(0);
  expect(frameAt(1_000_000_100, 3, 10, 'loop').index).toBe(2);
  expect(animationDuration(3, 10, 'loop')).toBe(300);
});

it('holds the final Once frame for its full duration before finishing', () => {
  expect(frameAt(200, 3, 10, 'once')).toEqual({ index: 2, finished: false });
  expect(frameAt(299.99, 3, 10, 'once').finished).toBe(false);
  expect(frameAt(300, 3, 10, 'once')).toEqual({ index: 2, finished: true });
  expect(frameAt(Number.MAX_VALUE, 3, 10, 'once')).toEqual({
    index: 2,
    finished: true,
  });
  expect(animationDuration(3, 10, 'once')).toBe(300);
});

it('round-trips seek positions without advancing times just before a boundary', () => {
  expect(frameAt((15 * 1000) / 7, 32, 7, 'loop').index).toBe(15);
  for (const mode of ['loop', 'once', 'ping-pong'] as const) {
    for (let fps = 1; fps <= 60; fps++) {
      for (let index = 1; index < 256; index++) {
        const boundary = (index * 1000) / fps;
        expect(frameAt(boundary, 256, fps, mode).index).toBe(index);
        expect(frameAt(boundary - 0.000001, 256, fps, mode).index).toBe(
          index - 1,
        );
      }
    }
  }
});

it('ping-pongs without duplicating endpoints, including two-frame sequences', () => {
  expect(
    Array.from(
      { length: 9 },
      (_, step) => frameAt(step * 100, 4, 10, 'ping-pong').index,
    ),
  ).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2]);
  expect(
    Array.from(
      { length: 5 },
      (_, step) => frameAt(step * 100, 2, 10, 'ping-pong').index,
    ),
  ).toEqual([0, 1, 0, 1, 0]);
  expect(animationDuration(4, 10, 'ping-pong')).toBe(600);
});

it('handles empty and single-frame sequences at the FPS limits', () => {
  for (const mode of ['loop', 'once', 'ping-pong'] as const) {
    expect(frameAt(500, 0, 1, mode)).toEqual({ index: -1, finished: true });
    expect(animationDuration(0, 60, mode)).toBe(0);
    expect(frameAt(0, 1, 1, mode)).toEqual({ index: 0, finished: false });
    expect(frameAt(1000, 1, 1, mode).finished).toBe(mode === 'once');
    expect(frameAt(1000 / 60, 2, 60, mode).index).toBe(1);
    expect(animationDuration(1, 60, mode)).toBeCloseTo(1000 / 60);
  }
});

it('normalizes invalid elapsed time and rejects invalid sequence configuration', () => {
  for (const elapsed of [-1, NaN, Infinity, -Infinity])
    expect(frameAt(elapsed, 3, 10, 'loop').index).toBe(0);
  for (const fps of [0, 61, NaN, Infinity]) {
    expect(() => frameAt(0, 3, fps, 'loop')).toThrow(RangeError);
    expect(() => animationDuration(3, fps, 'loop')).toThrow(RangeError);
  }
  for (const count of [-1, 1.5, NaN, Infinity])
    expect(() => frameAt(0, count, 10, 'once')).toThrow(RangeError);
  expect(frameAt(Number.MAX_VALUE, 3, 60, 'loop').index).toBeGreaterThanOrEqual(
    0,
  );
});

it('samples custom per-entry durations in Once, Loop and Ping-pong modes', () => {
  const durations = [50, 200, 100];
  expect(animationDuration(3, 12, 'ping-pong', durations)).toBe(550);
  expect(
    [0, 49, 50, 249, 250, 349, 350, 549, 550].map(
      (ms) => frameAt(ms, 3, 12, 'ping-pong', durations).index,
    ),
  ).toEqual([0, 0, 1, 1, 2, 2, 1, 1, 0]);
  expect(frameAt(349, 3, 12, 'once', durations)).toEqual({
    index: 2,
    finished: false,
  });
  expect(frameAt(350, 3, 12, 'once', durations)).toEqual({
    index: 2,
    finished: true,
  });
  for (const invalid of [[10], [50, 0, 100], [50, 1.5, 100], [50, 60001, 100]])
    expect(() => animationDuration(3, 12, 'loop', invalid)).toThrow();
});

it('prepared timing matches boundary samples and snapshots custom durations', async () => {
  const { createPlaybackSampler } = await import('./playback');
  const durations = [50, 200, 100];
  for (const mode of ['loop', 'once', 'ping-pong'] as const) {
    const sampler = createPlaybackSampler(3, 12, mode, durations);
    expect(sampler.duration).toBe(animationDuration(3, 12, mode, durations));
    for (const ms of [
      -1,
      0,
      49.99,
      50,
      249,
      250,
      349,
      350,
      550,
      1e12,
      Infinity,
    ])
      expect(sampler.sample(ms)).toEqual(frameAt(ms, 3, 12, mode, durations));
  }
  const sampler = createPlaybackSampler(3, 12, 'loop', durations);
  durations[0] = 1000;
  expect(sampler.sample(50).index).toBe(1);
  expect(createPlaybackSampler(0, 12, 'loop', []).sample(0)).toEqual({
    index: -1,
    finished: true,
  });
});
