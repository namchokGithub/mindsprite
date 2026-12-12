import { decompressFrame, parseGIF } from 'gifuct-js';
import {
  MAX_IMAGE_FILE_BYTES,
  validateImageDimensions,
} from './image-validation';

export const MAX_GIF_FRAMES = 512;
export const MAX_GIF_WORK_PIXELS = 32_000_000;

/** Validate every block and allocation before invoking the decoder. */
export function inspectGif(bytes: Uint8Array) {
  const fail = (): never => {
    throw new Error('GIF is damaged, truncated or uses unsupported blocks.');
  };
  if (!bytes.length || bytes.length > MAX_IMAGE_FILE_BYTES)
    throw new Error('Choose a GIF of 50 MB or less.');
  const signature = String.fromCharCode(...bytes.subarray(0, 6));
  if (signature !== 'GIF87a' && signature !== 'GIF89a') fail();
  let cursor = 6;
  const skip = (count: number) => {
    if (cursor + count > bytes.length) fail();
    cursor += count;
  };
  const byte = () => {
    if (cursor >= bytes.length) fail();
    return bytes[cursor++]!;
  };
  const u16 = () => byte() + byte() * 256;
  const width = u16();
  const height = u16();
  validateImageDimensions(width, height);
  const flags = byte();
  byte();
  byte();
  if (flags & 128) skip(3 * 2 ** ((flags & 7) + 1));
  const blocks = () => {
    for (let size = byte(); size; size = byte()) skip(size);
  };
  let frameCount = 0;
  let ended = false;
  while (cursor < bytes.length) {
    const kind = byte();
    if (kind === 0x3b) {
      ended = true;
      break;
    }
    if (kind === 0x21) {
      const label = byte();
      if (label === 0xf9) {
        if (byte() !== 4) fail();
        const control = byte();
        if (((control >> 2) & 7) > 3) fail();
        skip(3);
        if (byte() !== 0) fail();
      } else if (label === 0xfe || label === 0xff) blocks();
      else fail();
    } else if (kind === 0x2c) {
      const left = u16();
      const top = u16();
      const w = u16();
      const h = u16();
      const packed = byte();
      if (!w || !h || left + w > width || top + h > height) fail();
      if (packed & 128) skip(3 * 2 ** ((packed & 7) + 1));
      const codeSize = byte();
      if (codeSize < 2 || codeSize > 8) fail();
      blocks();
      frameCount++;
      if (
        frameCount > MAX_GIF_FRAMES ||
        frameCount * width * height > MAX_GIF_WORK_PIXELS
      )
        throw new Error(
          'GIF import supports up to 512 frames and 32 million total rendered pixels.',
        );
    } else fail();
  }
  if (!ended || !frameCount || cursor !== bytes.length) fail();
  return { width, height, frameCount };
}

/** Composited RGBA frames; each yield is borrowed until the next iteration. */
export function* decodeGifFrames(bytes: Uint8Array<ArrayBuffer>) {
  const info = inspectGif(bytes);
  const gif = parseGIF(bytes.buffer);
  const pixels = new Uint8ClampedArray(info.width * info.height * 4);
  let initialized = false;
  for (const source of gif.frames) {
    if (!('image' in source)) continue;
    const frame = decompressFrame(source, gif.gct, true);
    const bg = gif.gct?.[gif.lsd.backgroundColorIndex] ?? [0, 0, 0];
    const transparent = frame.transparentIndex !== undefined;
    const fill = (left: number, top: number, width: number, height: number) => {
      for (let y = top; y < top + height; y++)
        for (let x = left; x < left + width; x++) {
          const offset = (y * info.width + x) * 4;
          pixels[offset] = transparent ? 0 : bg[0]!;
          pixels[offset + 1] = transparent ? 0 : bg[1]!;
          pixels[offset + 2] = transparent ? 0 : bg[2]!;
          pixels[offset + 3] = transparent ? 0 : 255;
        }
    };
    if (!initialized) {
      fill(0, 0, info.width, info.height);
      initialized = true;
    }
    const previous = frame.disposalType === 3 ? pixels.slice() : undefined;
    const { left, top, width, height } = frame.dims;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (!frame.patch[offset + 3]) continue;
        pixels.set(
          frame.patch.subarray(offset, offset + 4),
          ((top + y) * info.width + left + x) * 4,
        );
      }
    yield {
      pixels,
      width: info.width,
      height: info.height,
      durationMs: Math.min(60000, Math.max(10, frame.delay || 100)),
    };
    if (frame.disposalType === 2) fill(left, top, width, height);
    else if (previous) pixels.set(previous);
  }
}
