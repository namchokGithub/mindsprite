import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { MAX_EXPORT_BYTES } from '../../core/export/export-settings';

/** Worker-owned GIF stream. RGBA input buffers are discarded after each frame. */
export function createGifCodec(
  width: number,
  height: number,
  fps: number,
  once: boolean,
) {
  const gif = GIFEncoder();
  let elapsedMs = 0;
  return {
    frame(data: Uint8ClampedArray, durationMs?: number) {
      if (data.length !== width * height * 4)
        throw new Error('GIF frame dimensions do not match.');
      let transparent = false;
      for (let i = 3; i < data.length; i += 4)
        if (data[i]! <= 127) {
          transparent = true;
          break;
        }
      // Reserve a guaranteed transparent index, regardless of palette quantization.
      const palette = quantize(data, transparent ? 255 : 256, {
        format: 'rgb565',
      });
      const index = applyPalette(data, palette, 'rgb565');
      if (transparent) {
        const transparentIndex = palette.length;
        palette.push([0, 0, 0]);
        for (let i = 0; i < index.length; i++)
          if (data[i * 4 + 3]! <= 127) index[i] = transparentIndex;
      }
      const previous = Math.round(elapsedMs / 10);
      if (
        durationMs !== undefined &&
        (!Number.isFinite(durationMs) || durationMs < 1 || durationMs > 60000)
      )
        throw new Error('Invalid GIF frame duration.');
      elapsedMs += durationMs ?? 1000 / fps;
      const delay = Math.max(10, (Math.round(elapsedMs / 10) - previous) * 10);
      gif.writeFrame(index, width, height, {
        palette,
        delay,
        repeat: once ? -1 : 0,
        transparent,
        transparentIndex: transparent ? palette.length - 1 : 0,
        dispose: 2,
      });
      if (gif.bytesView().byteLength > MAX_EXPORT_BYTES)
        throw new Error(
          'GIF exceeds the 128 MB output limit. Export fewer frames.',
        );
    },
    finish() {
      gif.finish();
      const bytes = gif.bytes();
      if (bytes.byteLength > MAX_EXPORT_BYTES)
        throw new Error(
          'GIF exceeds the 128 MB output limit. Export fewer frames.',
        );
      return bytes;
    },
  };
}
