import type { RgbaBuffer } from '../../core/image/rgba-buffer';
import type { Rect } from '../../core/models/frame';
import { withDecodedImage } from '../browser/asset-images';

/**
 * Checked on the main thread. Browsers that expose these on window expose
 * them in dedicated workers too; without them the main thread decodes.
 */
export function canDecodeInWorker(): boolean {
  return (
    typeof createImageBitmap === 'function' &&
    typeof OffscreenCanvas === 'function' &&
    'getContext' in OffscreenCanvas.prototype
  );
}

/**
 * Worker-side decode. Reads only `rect` (default: the whole image); parts of
 * the rect outside the image stay transparent, matching `extractRect`.
 */
export async function decodeInWorker(
  blob: Blob,
  rect?: Rect,
): Promise<RgbaBuffer> {
  const bitmap = await createImageBitmap(blob);
  try {
    const { x, y, width, height } = rect ?? {
      x: 0,
      y: 0,
      width: bitmap.width,
      height: bitmap.height,
    };
    const canvas = new OffscreenCanvas(width, height);
    try {
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('2D canvas is unavailable in the worker.');
      context.drawImage(bitmap, -x, -y);
      return {
        width,
        height,
        data: context.getImageData(0, 0, width, height).data,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    bitmap.close();
  }
}

/** Main-thread fallback. Shares the asset decode queue so decodes stay serialized. */
export function decodeOnMainThread(blob: Blob): Promise<RgbaBuffer> {
  return withDecodedImage(blob, undefined, (image) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    try {
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('2D canvas is unavailable.');
      context.drawImage(image.source, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      return { width: image.width, height: image.height, data };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
}
