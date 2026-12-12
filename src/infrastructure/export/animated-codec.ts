import { zlibSync } from 'fflate';
import { MAX_EXPORT_BYTES } from '../../core/export/export-settings';

function concat(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  if (size > MAX_EXPORT_BYTES)
    throw new Error('Animation exceeds the 128 MB export limit.');
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
function u32(value: number, little = false) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, little);
  return bytes;
}
const text = (value: string) => new TextEncoder().encode(value);
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let c = index;
  for (let bit = 0; bit < 8; bit++)
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function pngChunk(type: string, bytes: Uint8Array) {
  const body = concat([text(type), bytes]);
  let crc = 0xffffffff;
  for (const byte of body) crc = crcTable[(crc ^ byte) & 255]! ^ (crc >>> 8);
  return concat([u32(bytes.length), body, u32((crc ^ 0xffffffff) >>> 0)]);
}
function rgbaScanlines(data: Uint8ClampedArray, width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    data.length !== width * height * 4
  )
    throw new Error('Invalid PNG frame dimensions.');
  const stride = width * 4,
    scanlines = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++)
    scanlines.set(
      data.subarray(y * stride, (y + 1) * stride),
      y * (stride + 1) + 1,
    );
  return zlibSync(scanlines, { level: 6 });
}
export function encodePng(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  const compressed = rgbaScanlines(data, width, height),
    header = new Uint8Array(13);
  new DataView(header.buffer).setUint32(0, width);
  new DataView(header.buffer).setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  return concat([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', new Uint8Array()),
  ]);
}
/** Full RGBA frames, source blending and background disposal preserve transparent pixels. */
export function createApngCodec(
  width: number,
  height: number,
  count: number,
  once: boolean,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 8190
  )
    throw new Error('Invalid APNG dimensions or frame count.');
  const header = new Uint8Array(13);
  new DataView(header.buffer).setUint32(0, width);
  new DataView(header.buffer).setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('acTL', concat([u32(count), u32(once ? 1 : 0)])),
  ];
  let sequence = 0,
    frames = 0,
    bytes = parts.reduce((sum, part) => sum + part.length, 0);
  const append = (part: Uint8Array<ArrayBuffer>) => {
    bytes += part.length;
    if (bytes > MAX_EXPORT_BYTES)
      throw new Error('APNG exceeds the 128 MB export limit.');
    parts.push(part);
  };
  return {
    frame(data: Uint8ClampedArray, durationMs: number) {
      if (
        data.length !== width * height * 4 ||
        frames >= count ||
        !Number.isFinite(durationMs) ||
        durationMs < 1 ||
        durationMs > 60000
      )
        throw new Error('Invalid APNG frame.');
      const control = new Uint8Array(26),
        view = new DataView(control.buffer);
      view.setUint32(0, sequence++);
      view.setUint32(4, width);
      view.setUint32(8, height);
      view.setUint16(20, Math.round(durationMs));
      view.setUint16(22, 1000);
      control[24] = 1;
      control[25] = 0;
      append(pngChunk('fcTL', control));
      const compressed = rgbaScanlines(data, width, height);
      append(
        frames === 0
          ? pngChunk('IDAT', compressed)
          : pngChunk('fdAT', concat([u32(sequence++), compressed])),
      );
      frames++;
    },
    finish() {
      if (frames !== count)
        throw new Error('APNG frame sequence is incomplete.');
      append(pngChunk('IEND', new Uint8Array()));
      return concat(parts);
    },
  };
}
function riffChunk(type: string, bytes: Uint8Array) {
  return concat([
    text(type),
    u32(bytes.length, true),
    bytes,
    ...(bytes.length % 2 ? [new Uint8Array(1)] : []),
  ]);
}
function uint24(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
}
/** Multiplex browser-encoded WebP bitstreams; no image encoder is implemented here. */
export function createAnimatedWebpCodec(
  width: number,
  height: number,
  count: number,
  once: boolean,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 8190
  )
    throw new Error('Invalid WebP dimensions or frame count.');
  const extended = new Uint8Array(10);
  extended[0] = 0x12;
  uint24(extended, 4, width - 1);
  uint24(extended, 7, height - 1);
  const animation = new Uint8Array(6);
  new DataView(animation.buffer).setUint16(4, once ? 1 : 0, true);
  const parts = [riffChunk('VP8X', extended), riffChunk('ANIM', animation)];
  let frames = 0,
    bytes = 30;
  return {
    frame(data: Uint8Array, durationMs: number) {
      if (
        frames >= count ||
        !Number.isFinite(durationMs) ||
        durationMs < 1 ||
        durationMs > 60000
      )
        throw new Error('Invalid animated WebP frame.');
      const decoder = new TextDecoder();
      if (
        data.length < 20 ||
        decoder.decode(data.subarray(0, 4)) !== 'RIFF' ||
        decoder.decode(data.subarray(8, 12)) !== 'WEBP' ||
        new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(
          4,
          true,
        ) !==
          data.length - 8
      )
        throw new Error('The browser did not produce a valid WebP image.');
      const chunks: Uint8Array[] = [];
      let offset = 12,
        hasImage = false,
        hasAlpha = false;
      while (offset < data.length) {
        if (offset + 8 > data.length) throw new Error('Invalid WebP chunk.');
        const type = decoder.decode(data.subarray(offset, offset + 4));
        const length = new DataView(
          data.buffer,
          data.byteOffset + offset + 4,
          4,
        ).getUint32(0, true);
        const end = offset + 8 + length + (length % 2);
        if (end > data.length) throw new Error('Invalid WebP chunk size.');
        if (type === 'ALPH') {
          if (hasAlpha || hasImage)
            throw new Error('Invalid WebP alpha chunk order.');
          hasAlpha = true;
          chunks.push(data.slice(offset, end));
        } else if (type === 'VP8 ' || type === 'VP8L') {
          if (hasImage || length < 5 || (type === 'VP8L' && hasAlpha))
            throw new Error('Invalid WebP image chunks.');
          const payload = data.subarray(offset + 8, offset + 8 + length);
          let w: number, h: number;
          if (type === 'VP8L') {
            if (payload[0] !== 0x2f)
              throw new Error('Invalid lossless WebP header.');
            const bits = new DataView(
              payload.buffer,
              payload.byteOffset + 1,
              4,
            ).getUint32(0, true);
            w = (bits & 0x3fff) + 1;
            h = ((bits >>> 14) & 0x3fff) + 1;
          } else {
            if (
              length < 10 ||
              payload[3] !== 0x9d ||
              payload[4] !== 0x01 ||
              payload[5] !== 0x2a
            )
              throw new Error('Invalid WebP key frame.');
            const view = new DataView(
              payload.buffer,
              payload.byteOffset,
              payload.length,
            );
            w = view.getUint16(6, true) & 0x3fff;
            h = view.getUint16(8, true) & 0x3fff;
          }
          if (w !== width || h !== height)
            throw new Error('WebP frame dimensions do not match.');
          hasImage = true;
          chunks.push(data.slice(offset, end));
        } else if (
          type !== 'VP8X' &&
          type !== 'ICCP' &&
          type !== 'EXIF' &&
          type !== 'XMP '
        )
          throw new Error('Unsupported WebP frame chunk.');
        offset = end;
      }
      if (!hasImage) throw new Error('WebP frame has no image bitstream.');
      const header = new Uint8Array(16);
      uint24(header, 6, width - 1);
      uint24(header, 9, height - 1);
      uint24(header, 12, Math.round(durationMs));
      header[15] = 2;
      const chunk = riffChunk('ANMF', concat([header, ...chunks]));
      bytes += chunk.length;
      if (bytes + 12 > MAX_EXPORT_BYTES)
        throw new Error('Animated WebP exceeds the 128 MB export limit.');
      parts.push(chunk);
      frames++;
    },
    finish() {
      if (frames !== count)
        throw new Error('WebP frame sequence is incomplete.');
      const body = concat([text('WEBP'), ...parts]);
      return concat([text('RIFF'), u32(body.length, true), body]);
    },
  };
}
