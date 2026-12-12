// @vitest-environment node
import { expect, it } from 'vitest';
import { createGifCodec } from './codec';

/** Reads structural GIF blocks without adding a decoder dependency. */
function blocks(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 13 + (bytes[10]! & 0x80 ? 3 * 2 ** ((bytes[10]! & 7) + 1) : 0);
  const controls: {
    delay: number;
    transparent: boolean;
    index: number;
    disposal: number;
  }[] = [];
  const images: { width: number; height: number }[] = [];
  const skipData = () => {
    while (bytes[offset]) offset += bytes[offset]! + 1;
    offset++;
  };
  while (offset < bytes.length && bytes[offset] !== 0x3b) {
    if (bytes[offset] === 0x21) {
      const label = bytes[offset + 1];
      offset += 2;
      if (label === 0xf9)
        controls.push({
          delay: view.getUint16(offset + 2, true) * 10,
          transparent: Boolean(bytes[offset + 1]! & 1),
          index: bytes[offset + 4]!,
          disposal: (bytes[offset + 1]! >> 2) & 7,
        });
      skipData();
    } else if (bytes[offset] === 0x2c) {
      images.push({
        width: view.getUint16(offset + 5, true),
        height: view.getUint16(offset + 7, true),
      });
      const packed = bytes[offset + 9]!;
      offset += 10;
      if (packed & 0x80) offset += 3 * 2 ** ((packed & 7) + 1);
      offset++;
      skipData();
    } else throw new Error('Unexpected GIF block');
  }
  expect(bytes[offset]).toBe(0x3b);
  return { controls, images };
}
it('encodes transparent frames with correct dimensions, duration and disposal', () => {
  const codec = createGifCodec(2, 1, 60, true);
  const pixels = new Uint8ClampedArray([255, 0, 0, 255, 12, 34, 56, 0]);
  for (let i = 0; i < 60; i++) codec.frame(pixels);
  const output = codec.finish();
  expect(new TextDecoder().decode(output.slice(0, 6))).toBe('GIF89a');
  const result = blocks(output);
  expect(result.images).toHaveLength(60);
  expect(
    result.images.every((image) => image.width === 2 && image.height === 1),
  ).toBe(true);
  expect(result.controls.reduce((sum, control) => sum + control.delay, 0)).toBe(
    1000,
  );
  expect(
    result.controls.every(
      (control) =>
        control.transparent &&
        control.disposal === 2 &&
        control.index > 0 &&
        control.index < 256,
    ),
  ).toBe(true);
  expect(new TextDecoder().decode(output)).not.toContain('NETSCAPE2.0');
  const loop = createGifCodec(1, 1, 12, false);
  loop.frame(new Uint8ClampedArray([0, 255, 0, 255]));
  expect(new TextDecoder().decode(loop.finish())).toContain('NETSCAPE2.0');
});

it('quantizes saved per-entry durations cumulatively and rejects invalid timing', () => {
  const codec = createGifCodec(1, 1, 12, false);
  const pixels = new Uint8ClampedArray([255, 0, 0, 255]);
  codec.frame(pixels, 125);
  codec.frame(pixels, 275);
  codec.frame(pixels, 100);
  expect(
    blocks(codec.finish()).controls.map((control) => control.delay),
  ).toEqual([130, 270, 100]);
  expect(() => createGifCodec(1, 1, 12, false).frame(pixels, NaN)).toThrow(
    'duration',
  );
});
