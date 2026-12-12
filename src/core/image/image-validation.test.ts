// @vitest-environment node
import { expect, it } from 'vitest';
import { inspectImageBlob } from './image-validation';

function png(width = 16, height = 8, animated = false) {
  const data = new Uint8Array(animated ? 77 : 57);
  data.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(data.buffer);
  view.setUint32(8, 13);
  data.set([73, 72, 68, 82], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  data[24] = 8;
  data[25] = 6;
  let offset = 33;
  if (animated) {
    view.setUint32(offset, 8);
    data.set([97, 99, 84, 76], offset + 4);
    offset += 20;
  }
  data.set([73, 68, 65, 84], offset + 4);
  offset += 12;
  data.set([73, 69, 78, 68], offset + 4);
  return data;
}
function webp(chunk: 'VP8 ' | 'VP8L' | 'VP8X', animated = false) {
  const payload =
    chunk === 'VP8L'
      ? [47, 15, 192, 1, 0]
      : chunk === 'VP8 '
        ? [0, 0, 0, 157, 1, 42, 16, 0, 8, 0]
        : [animated ? 2 : 0, 0, 0, 0, 15, 0, 0, 7, 0, 0];
  const data = new Uint8Array(20 + payload.length + (payload.length % 2));
  data.set([82, 73, 70, 70]);
  new DataView(data.buffer).setUint32(4, data.length - 8, true);
  data.set([87, 69, 66, 80], 8);
  data.set(
    [...chunk].map((char) => char.charCodeAt(0)),
    12,
  );
  new DataView(data.buffer).setUint32(16, payload.length, true);
  data.set(payload, 20);
  return data;
}

it('reads PNG, JPEG and WebP dimensions without decoding pixels', async () => {
  const jpeg = new Uint8Array([
    255, 216, 255, 192, 0, 11, 8, 0, 8, 0, 16, 1, 1, 17, 0, 255, 217,
  ]);
  for (const blob of [
    new Blob([png()], { type: 'image/png' }),
    new Blob([jpeg], { type: 'image/jpeg' }),
    new Blob([webp('VP8 ')], { type: 'image/webp' }),
    new Blob([webp('VP8L')]),
    new Blob([webp('VP8X')]),
  ]) {
    expect(await inspectImageBlob(blob)).toMatchObject({
      width: 16,
      height: 8,
    });
  }
});

it('rejects spoofed, truncated, animated, oversized, and excessive-dimension files before decode', async () => {
  class Oversized extends Blob {
    get size() {
      return 50_000_001;
    }
  }
  const invalid = [
    new Blob(),
    new Blob(['<svg/>'], { type: 'image/png' }),
    new Blob([png()], { type: 'image/jpeg' }),
    new Blob([png().slice(0, 25)]),
    new Blob([png(8193, 1)]),
    new Blob([png(0, 8)]),
    new Blob([png(16, 8, true)]),
    new Blob([webp('VP8X', true)]),
    new Oversized(),
  ];
  for (const blob of invalid)
    await expect(inspectImageBlob(blob)).rejects.toThrow();
});
