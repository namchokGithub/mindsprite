import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { gifDelay } from '../../core/export/gif-sequence';
import { MAX_EXPORT_BYTES } from '../../core/export/export-settings';

/** Worker-owned GIF stream. RGBA input buffers are discarded after each frame. */
export function createGifCodec(
  width: number,
  height: number,
  fps: number,
  once: boolean,
) {
  const gif = GIFEncoder();
  let count = 0;
  return {
    frame(data: Uint8ClampedArray) {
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
      gif.writeFrame(index, width, height, {
        palette,
        delay: gifDelay(count++, fps),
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
