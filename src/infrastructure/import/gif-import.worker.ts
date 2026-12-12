import { decodeGifFrames, inspectGif } from '@/core/image/gif';
import type { GifImportData } from './gif-import';
import { encodePng } from '../export/animated-codec';

self.onmessage = async (event: MessageEvent<Blob>) => {
  try {
    const bytes = new Uint8Array(await event.data.arrayBuffer());
    const { width, height, frameCount } = inspectGif(bytes);
    const columns = Math.min(
      Math.floor(8192 / width),
      Math.max(1, Math.ceil(Math.sqrt((frameCount * height) / width))),
    );
    const rows = Math.floor(8192 / height);
    const perSheet = columns * rows;
    const result: GifImportData = { width, height, sheets: [], frames: [] };
    const frames = decodeGifFrames(bytes);
    let index = 0;
    let totalBytes = 0;
    while (index < frameCount) {
      const count = Math.min(perSheet, frameCount - index);
      const sheetWidth = Math.min(columns, count) * width;
      const sheetHeight = Math.ceil(count / columns) * height;
      const pixels = new Uint8ClampedArray(sheetWidth * sheetHeight * 4);
      for (let i = 0; i < count; i++) {
        const decoded = frames.next();
        if (decoded.done)
          throw new Error('GIF frame count does not match its header.');
        const x = (i % columns) * width;
        const y = Math.floor(i / columns) * height;
        for (let row = 0; row < height; row++)
          pixels.set(
            decoded.value.pixels.subarray(
              row * width * 4,
              (row + 1) * width * 4,
            ),
            ((y + row) * sheetWidth + x) * 4,
          );
        result.frames.push({
          sheet: result.sheets.length,
          rect: { x, y, width, height },
          durationMs: decoded.value.durationMs,
        });
        index++;
        self.postMessage({
          type: 'progress',
          fraction: (index / frameCount) * 0.8,
        });
      }
      const blob = new Blob([encodePng(pixels, sheetWidth, sheetHeight)], {
        type: 'image/png',
      });
      totalBytes += blob.size;
      if (blob.size > 50_000_000 || totalBytes > 128_000_000)
        throw new Error('Decoded GIF images exceed the import safety limit.');
      result.sheets.push({ blob, width: sheetWidth, height: sheetHeight });
    }
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({
      type: 'error',
      error: error instanceof Error ? error.message : 'GIF import failed.',
    });
  }
};
