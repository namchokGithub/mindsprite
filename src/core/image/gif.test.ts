// @vitest-environment node
import { expect, it } from 'vitest';
import { GIFEncoder } from 'gifenc';
import { decodeGifFrames, inspectGif } from './gif';

function fixture() {
  const encoder = GIFEncoder();
  const palette = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [0, 0, 0],
  ];
  for (const [index, frame] of [
    [0, 0],
    [3, 1],
    [2, 3],
    [3, 1],
  ].entries())
    encoder.writeFrame(new Uint8Array(frame), 2, 1, {
      palette,
      delay: (index + 1) * 100,
      dispose: [1, 3, 2, 1][index]!,
      transparent: true,
      transparentIndex: 3,
      repeat: 0,
    });
  encoder.finish();
  return encoder.bytes();
}

it('composites transparent GIF patches and restore-previous/background disposal', () => {
  const bytes = fixture();
  expect(inspectGif(bytes)).toEqual({ width: 2, height: 1, frameCount: 4 });
  const frames = Array.from(decodeGifFrames(bytes), (frame) => ({
    ...frame,
    pixels: [...frame.pixels],
  }));
  expect(frames.map((frame) => frame.durationMs)).toEqual([100, 200, 300, 400]);
  expect(frames.map((frame) => frame.pixels)).toEqual([
    [255, 0, 0, 255, 255, 0, 0, 255],
    [255, 0, 0, 255, 0, 255, 0, 255],
    [0, 0, 255, 255, 255, 0, 0, 255],
    [0, 0, 0, 0, 0, 255, 0, 255],
  ]);
});

it('rejects malformed blocks and excessive decoded allocations before decoding', () => {
  const bytes = fixture();
  expect(() => inspectGif(bytes.subarray(0, bytes.length - 1))).toThrow(
    /damaged/,
  );
  const enormous = bytes.slice();
  enormous[6] = 0;
  enormous[7] = 32;
  enormous[8] = 0;
  enormous[9] = 32;
  expect(() => inspectGif(enormous)).toThrow(/32 million/);
  const trailing = new Uint8Array(bytes.length + 1);
  trailing.set(bytes);
  expect(() => inspectGif(trailing)).toThrow(/damaged/);
});
