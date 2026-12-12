// @vitest-environment node
import { expect, it } from 'vitest';
import { applyEdits } from './apply-edits';
import { validateFrameEdit } from './frame-edit';
import { createRgbaBuffer } from './rgba-buffer';
import { autoSlice } from '../sprite/auto-slice';
import { guideRects } from '../sprite/guides';

it('restores erased pixels after geometric edits without restoring a removed background or mutating sources', () => {
  const source = {
    width: 3,
    height: 1,
    data: new Uint8ClampedArray([
      255, 0, 255, 255, 0, 255, 0, 255, 255, 0, 0, 255,
    ]),
  };
  const original = source.data.slice();
  const rect = { x: 0, y: 0, width: 2, height: 1 };
  const result = applyEdits(source, [
    {
      type: 'remove-background',
      color: [255, 0, 255],
      tolerance: 0,
      mode: 'global',
    },
    { type: 'erase', rect },
    { type: 'flip', axis: 'horizontal' },
    { type: 'restore', rect: { x: 1, y: 0, width: 2, height: 1 } },
  ]);
  expect(Array.from(result.data)).toEqual([
    255, 0, 0, 255, 0, 255, 0, 255, 255, 0, 255, 0,
  ]);
  expect(source.data).toEqual(original);
  expect(
    validateFrameEdit({ type: 'erase', rect: { ...rect, width: 4 } }, source),
  ).toHaveLength(1);
  expect(
    validateFrameEdit({ type: 'restore', rect: { ...rect, x: -1 } }, source),
  ).toHaveLength(1);
});

it('builds guide regions in reading order and rejects invalid or excessive cuts', () => {
  expect(guideRects({ width: 12, height: 8 }, '8,4,4', '3')).toEqual([
    { x: 0, y: 0, width: 4, height: 3 },
    { x: 4, y: 0, width: 4, height: 3 },
    { x: 8, y: 0, width: 4, height: 3 },
    { x: 0, y: 3, width: 4, height: 5 },
    { x: 4, y: 3, width: 4, height: 5 },
    { x: 8, y: 3, width: 4, height: 5 },
  ]);
  for (const text of ['0', '12', '-1', '1.5', '1,'])
    expect(() => guideRects({ width: 12, height: 8 }, text, '')).toThrow();
  const many = Array.from({ length: 65 }, (_, i) => i + 1).join(',');
  expect(() => guideRects({ width: 100, height: 100 }, many, many)).toThrow(
    '4096',
  );
});

it('detects sprites on a solid background using corner consensus with tolerance', () => {
  const image = createRgbaBuffer(7, 3);
  for (let i = 0; i < image.data.length; i += 4)
    image.data.set([255, 0, 255, 255], i);
  image.data.set([0, 255, 0, 255], (1 * 7 + 1) * 4);
  image.data.set([0, 255, 0, 255], (1 * 7 + 5) * 4);
  image.data.set([254, 0, 254, 255], 0);
  expect(
    autoSlice(image, { solidBackground: true, backgroundTolerance: 1 }),
  ).toEqual([
    { x: 1, y: 1, width: 1, height: 1 },
    { x: 5, y: 1, width: 1, height: 1 },
  ]);
  expect(image.data[3]).toBe(255);
});
