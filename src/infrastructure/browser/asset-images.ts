import {
  inspectImageBlob,
  validateImageDimensions,
} from '../../core/image/image-validation';

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}
let imageQueue: Promise<unknown> = Promise.resolve();

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException('Image operation cancelled.', 'AbortError');
}

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(blob);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image could not be decoded.'));
      image.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => {
        image.src = '';
        URL.revokeObjectURL(url);
      },
    };
  } catch (error) {
    image.src = '';
    URL.revokeObjectURL(url);
    throw error;
  }
}

// Import checks and visible thumbnails share one decode queue to bound memory.
export function withDecodedImage<T>(
  blob: Blob,
  signal: AbortSignal | undefined,
  work: (image: DecodedImage) => Promise<T> | T,
): Promise<T> {
  const result = imageQueue.then(async () => {
    checkCancelled(signal);
    let image: DecodedImage;
    try {
      image = await decodeImage(blob);
    } catch {
      throw new Error(
        'The image could not be decoded. It may be damaged or unsupported by this browser.',
      );
    }
    try {
      checkCancelled(signal);
      validateImageDimensions(image.width, image.height);
      return await work(image);
    } finally {
      image.close();
    }
  });
  imageQueue = result.catch(() => undefined);
  return result;
}

export async function prepareAssetImage(file: File, signal?: AbortSignal) {
  if (!file.name.trim() || file.name.length > 200)
    throw new Error('Rename the file to 1–200 characters before importing it.');
  checkCancelled(signal);
  const header = await inspectImageBlob(file);
  // Changing the MIME label for a browser-untyped file does not change its bytes.
  const blob = file.type ? file : file.slice(0, file.size, header.type);
  return withDecodedImage(blob, signal, (image) => {
    // JPEG EXIF orientation may exchange the encoded width and height.
    const same = image.width === header.width && image.height === header.height;
    const rotatedJpeg =
      header.type === 'image/jpeg' &&
      image.width === header.height &&
      image.height === header.width;
    if (!same && !rotatedJpeg)
      throw new Error('Decoded image dimensions do not match its header.');
    return { blob, width: image.width, height: image.height };
  });
}

export function createAssetThumbnail(
  blob: Blob,
  signal: AbortSignal,
): Promise<Blob> {
  return withDecodedImage(blob, signal, async (image) => {
    const scale = Math.min(1, 128 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Thumbnail rendering is unavailable.');
      context.imageSmoothingEnabled = false;
      context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      const thumbnail = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error('Thumbnail encoding failed.')),
          'image/png',
        ),
      );
      checkCancelled(signal);
      return thumbnail;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
}

/** Export only source pixels: independent of Konva, viewport and device DPI. */
export function exportSourcePng(
  blob: Blob,
  signal?: AbortSignal,
): Promise<Blob> {
  return withDecodedImage(blob, signal, async (image) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    try {
      const context = canvas.getContext('2d');
      if (!context)
        throw new Error('PNG export is unavailable in this browser.');
      context.imageSmoothingEnabled = false;
      context.drawImage(image.source, 0, 0);
      const png = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error('PNG encoding failed. Try exporting again.')),
          'image/png',
        ),
      );
      checkCancelled(signal);
      return png;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
}

export function downloadPng(blob: Blob, name: string): void {
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .split('')
    .filter((char) => char.charCodeAt(0) >= 32)
    .join('')
    .slice(0, 180)
    .trim();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${base || 'sprite'}.png`;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
