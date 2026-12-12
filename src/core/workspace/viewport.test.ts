// @vitest-environment node
import { expect, it } from 'vitest';
import { fitViewport, zoomAround } from './viewport';

it('keeps the source pixel under the pointer stable while zooming and clamps the zoom range', () => {
  const before = { x: 17, y: -23, scale: 2 };
  const pointer = { x: 321, y: 173 };
  const after = zoomAround(before, pointer, 4);
  expect((pointer.x - after.x) / after.scale).toBe(
    (pointer.x - before.x) / before.scale,
  );
  expect((pointer.y - after.y) / after.scale).toBe(
    (pointer.y - before.y) / before.scale,
  );
  expect(zoomAround(before, pointer, 100).scale).toBe(16);
  expect(zoomAround(before, pointer, 0).scale).toBe(0.1);
});

it('centers a fitted image and respects the same zoom bounds', () => {
  const fitted = fitViewport(
    { width: 800, height: 600 },
    { width: 300, height: 150 },
  );
  expect(fitted.x + 150 * fitted.scale).toBeCloseTo(400);
  expect(fitted.y + 75 * fitted.scale).toBeCloseTo(300);
  expect(fitted.x).toBeGreaterThanOrEqual(32);
  expect(
    fitViewport({ width: 320, height: 320 }, { width: 8192, height: 8192 })
      .scale,
  ).toBe(0.1);
});
