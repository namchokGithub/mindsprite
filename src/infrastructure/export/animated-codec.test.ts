import { expect, it } from 'vitest';
import { unzlibSync } from 'fflate';
import {
  createAnimatedWebpCodec,
  createApngCodec,
  encodePng,
} from './animated-codec';

function pngChunks(bytes: Uint8Array) {
  const chunks: { type: string; data: Uint8Array }[] = [];
  let offset = 8;
  while (offset < bytes.length) {
    const size = new DataView(
      bytes.buffer,
      bytes.byteOffset + offset,
      4,
    ).getUint32(0);
    chunks.push({
      type: new TextDecoder().decode(bytes.subarray(offset + 4, offset + 8)),
      data: bytes.slice(offset + 8, offset + 8 + size),
    });
    offset += size + 12;
  }
  expect(offset).toBe(bytes.length);
  return chunks;
}
it('writes lossless RGBA PNG and APNG frames with explicit durations, sequencing and once playback', () => {
  const red = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0]);
  const green = new Uint8ClampedArray([0, 255, 0, 255, 0, 0, 0, 0]);
  const png = pngChunks(encodePng(red, 2, 1));
  expect(unzlibSync(png.find((chunk) => chunk.type === 'IDAT')!.data)).toEqual(
    new Uint8Array([0, ...red]),
  );
  const codec = createApngCodec(2, 1, 2, true);
  codec.frame(red, 125);
  codec.frame(green, 275);
  const chunks = pngChunks(codec.finish());
  expect(chunks.map((chunk) => chunk.type)).toEqual([
    'IHDR',
    'acTL',
    'fcTL',
    'IDAT',
    'fcTL',
    'fdAT',
    'IEND',
  ]);
  expect(Array.from(chunks[1]!.data)).toEqual([0, 0, 0, 2, 0, 0, 0, 1]);
  const control = chunks.filter((chunk) => chunk.type === 'fcTL');
  expect(
    control.map((chunk) => new DataView(chunk.data.buffer).getUint16(20)),
  ).toEqual([125, 275]);
  expect(
    control.map((chunk) => new DataView(chunk.data.buffer).getUint32(0)),
  ).toEqual([0, 1]);
  expect(unzlibSync(chunks[3]!.data)).toEqual(new Uint8Array([0, ...red]));
  expect(new DataView(chunks[5]!.data.buffer).getUint32(0)).toBe(2);
  expect(unzlibSync(chunks[5]!.data.subarray(4))).toEqual(
    new Uint8Array([0, ...green]),
  );
  expect(() => createApngCodec(2, 1, 1, false).frame(red, NaN)).toThrow(
    'Invalid',
  );
  expect(() => createApngCodec(2, 1, 2, false).finish()).toThrow('incomplete');
});
it('multiplexes bounded WebP frames with canvas dimensions, alpha, per-frame timing and loop count', () => {
  // A minimal VP8L bitstream header, sufficient for container boundary validation.
  const source = new Uint8Array([
    82, 73, 70, 70, 18, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 5, 0, 0, 0, 47,
    1, 0, 0, 16, 0,
  ]);
  const codec = createAnimatedWebpCodec(2, 1, 2, false);
  codec.frame(source, 100);
  codec.frame(source, 250);
  const result = codec.finish();
  expect(new DataView(result.buffer).getUint32(4, true)).toBe(
    result.length - 8,
  );
  expect(new TextDecoder().decode(result.subarray(12, 16))).toBe('VP8X');
  expect(result[20]).toBe(0x12);
  expect(new TextDecoder().decode(result.subarray(30, 34))).toBe('ANIM');
  expect(result[42]).toBe(0);
  expect(result[43]).toBe(0);
  expect(new TextDecoder().decode(result.subarray(44, 48))).toBe('ANMF');
  expect(result[64]).toBe(100);
  expect(result[67]).toBe(2);
  expect(() =>
    createAnimatedWebpCodec(3, 1, 1, false).frame(source, 100),
  ).toThrow('dimensions');
  expect(() =>
    createAnimatedWebpCodec(2, 1, 1, false).frame(source.subarray(1), 100),
  ).toThrow('valid');
  expect(() => createAnimatedWebpCodec(2, 1, 2, false).finish()).toThrow(
    'incomplete',
  );
});
