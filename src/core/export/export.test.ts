import { expect, it } from 'vitest';
import type { Frame } from '../models/frame';
import { DEFAULT_EXPORT_SETTINGS as defaults } from './export-settings';
import { calculateLayout } from './layout';
import { exportBasename, frameFilename } from './naming';
import { exportMetadata } from './metadata';
import { gifDelay, gifSequence } from './gif-sequence';

const first: Frame = {
  id: 'a',
  projectId: 'p',
  sourceAssetId: 's',
  order: 0,
  sourceRect: { x: 0, y: 0, width: 4, height: 2 },
  edits: [],
  placement: null,
  createdAt: 0,
};
const second: Frame = {
  ...first,
  id: 'b',
  order: 1,
  edits: [{ type: 'rotate', quarterTurns: 1 }],
  placement: { canvasWidth: 6, canvasHeight: 8, offsetX: 1, offsetY: 2 },
};

it('lays out edited and placed frame references with padding, spacing, scale and repeated entries', () => {
  const settings = {
    ...defaults,
    columns: 2,
    cellWidth: 8,
    cellHeight: 10,
    padding: 1,
    spacing: 2,
    scale: 2,
  };
  const layout = calculateLayout([first, second, first], settings);
  expect(layout).toMatchObject({
    width: 40,
    height: 48,
    columns: 2,
    rows: 2,
    cellWidth: 16,
    cellHeight: 20,
  });
  expect(layout.positions).toEqual([
    { frameId: 'a', index: 0, x: 6, y: 10, width: 8, height: 4 },
    { frameId: 'b', index: 1, x: 24, y: 4, width: 12, height: 16 },
    { frameId: 'a', index: 2, x: 6, y: 34, width: 8, height: 4 },
  ]);
  expect(
    calculateLayout([first, second], { ...defaults, layout: 'vertical' }),
  ).toMatchObject({ width: 6, height: 16, columns: 1, rows: 2 });
  expect(
    calculateLayout([first, second], { ...defaults, layout: 'horizontal' }),
  ).toMatchObject({ width: 12, height: 8, columns: 2, rows: 1 });
});
it('rejects clipping, insufficient capacity, excessive output and invalid numeric inputs', () => {
  expect(() => calculateLayout([], defaults)).toThrow('Select');
  expect(() =>
    calculateLayout([first, second], { ...defaults, cellWidth: 4 }),
  ).toThrow('fit every');
  expect(() =>
    calculateLayout([first, second], { ...defaults, columns: 1, rows: 1 }),
  ).toThrow('room');
  expect(() =>
    calculateLayout([first], { ...defaults, padding: 8192 }),
  ).toThrow('dimensions');
  expect(() => calculateLayout([first], { ...defaults, scale: NaN })).toThrow(
    'scale',
  );
  expect(() => calculateLayout([first], { ...defaults, rows: 1.5 })).toThrow(
    'whole',
  );
  expect(() => calculateLayout([first], { ...defaults, scale: 0.125 })).toThrow(
    'dimensions',
  );
});
it('produces safe deterministic numbered basenames and metadata without missing animation references', () => {
  expect(exportBasename('../walk\\attack\u0000')).toBe('.._walk_attack_');
  expect(exportBasename('CON')).toBe('_CON');
  expect(exportBasename('..')).toBe('sprites');
  expect(frameFilename({ name: 'Walk', startNumber: 7, digits: 3 }, 1)).toBe(
    'Walk_008.png',
  );
  const animation = {
    id: 'anim',
    projectId: 'p',
    collectionId: 'c',
    name: 'Walk',
    action: 'walk',
    direction: 'south',
    fps: 12,
    loopMode: 'loop' as const,
    frameIds: ['a', 'b', 'a'],
    revision: 1,
  };
  const metadata = exportMetadata({
    frames: [first, second, first],
    assets: [],
    animation,
    settings: defaults,
  });
  expect(metadata.frames.map((f) => f.frameId)).toEqual(['a', 'b', 'a']);
  expect(metadata.frames[1]).toMatchObject({
    filename: 'sprites_001.png',
    sourceAssetId: 's',
    size: { width: 6, height: 8 },
  });
  expect(metadata.animation?.sequence.map((f) => f.entryIndex)).toEqual([
    0, 1, 2,
  ]);
  expect(metadata.animation?.sequence.map((f) => f.frameId)).toEqual([
    'a',
    'b',
    'a',
  ]);
  expect(
    exportMetadata({
      frames: [first],
      assets: [],
      animation,
      settings: defaults,
    }).animation,
  ).toBeNull();
});
it('exports ping-pong without duplicate endpoints and quantizes GIF delays without duration drift', () => {
  expect(gifSequence(4, 'ping-pong')).toEqual([0, 1, 2, 3, 2, 1]);
  expect(gifSequence(2, 'ping-pong')).toEqual([0, 1]);
  expect(gifSequence(1, 'ping-pong')).toEqual([0]);
  expect(
    Array.from({ length: 60 }, (_, index) => gifDelay(index, 60)).reduce(
      (a, b) => a + b,
    ),
  ).toBe(1000);
});

it('metadata dimensions match rounded destination edges at fractional scales', () => {
  const frame = { ...first, sourceRect: { x: 0, y: 0, width: 3, height: 3 } };
  const metadata = exportMetadata({
    frames: [frame],
    assets: [],
    settings: { ...defaults, padding: 1, scale: 0.5 },
  });
  expect(metadata.frames[0]?.rect).toMatchObject({
    x: 1,
    y: 1,
    width: 1,
    height: 1,
  });
  expect(metadata.frames[0]?.size).toEqual({ width: 1, height: 1 });
});

it('pads power-of-two textures, enforces their final maximum and groups rows without dropping shared frames', async () => {
  const { groupExportFrames } = await import('./grouping');
  const { textureSize } = await import('./layout');
  expect(
    textureSize({ width: 17, height: 9 }, { ...defaults, powerOfTwo: true }),
  ).toEqual({ width: 32, height: 16 });
  expect(() =>
    textureSize(
      { width: 17, height: 9 },
      { ...defaults, powerOfTwo: true, maxTextureSize: 24 },
    ),
  ).toThrow('maximum texture');
  const animations = ['walk', 'idle'].map((action, index) => ({
    id: action,
    projectId: 'p',
    collectionId: 'c',
    name: action,
    action,
    direction: 'south',
    fps: 12,
    loopMode: 'loop' as const,
    frameIds: index === 0 ? ['a', 'b'] : ['a'],
    revision: 1,
  }));
  const request = {
    frames: [second, first, first],
    assets: [],
    animations,
    settings: { ...defaults, groupByActionDirection: true, powerOfTwo: true },
  };
  const grouped = groupExportFrames(request);
  expect(grouped.frames.map((frame) => frame.id)).toEqual(['a', 'a', 'b']);
  expect(grouped.groups).toEqual([
    { action: 'idle', direction: 'south', indices: [0, 1] },
    { action: 'walk', direction: 'south', indices: [2] },
  ]);
  const layout = calculateLayout(
    grouped.frames,
    request.settings,
    grouped.groups,
  );
  expect(layout).toMatchObject({ width: 16, height: 16, columns: 2, rows: 2 });
  expect(layout.positions[2]?.y).toBe(8);
  expect(exportMetadata(request).groups).toEqual(grouped.groups);
});
