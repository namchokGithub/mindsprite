import type { Rect } from '@/core/models/frame';
import { MAX_IMAGE_FILE_BYTES } from '@/core/image/image-validation';

export interface GifImportData {
  width: number;
  height: number;
  sheets: { blob: Blob; width: number; height: number }[];
  frames: { sheet: number; rect: Rect; durationMs: number }[];
}

/** The worker owns decode buffers and PNG encoding; termination cancels both. */
export async function prepareGifImport(
  file: File,
  signal?: AbortSignal,
  onProgress?: (fraction: number) => void,
): Promise<GifImportData> {
  if (!file.name.trim() || file.name.length > 200)
    throw new Error('Rename the file to 1–200 characters before importing it.');
  if (!file.size || file.size > MAX_IMAGE_FILE_BYTES)
    throw new Error('Choose a GIF of 50 MB or less.');
  if (signal?.aborted)
    throw new DOMException('Import cancelled.', 'AbortError');
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./gif-import.worker.ts', import.meta.url),
      { type: 'module', name: 'mindsprite-gif-import' },
    );
    const cleanup = () => {
      signal?.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      cleanup();
      reject(new DOMException('Import cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = (
      event: MessageEvent<
        | { type: 'progress'; fraction: number }
        | { type: 'done'; result: GifImportData }
        | { type: 'error'; error: string }
      >,
    ) => {
      const message = event.data;
      if (message.type === 'progress') onProgress?.(message.fraction);
      else {
        cleanup();
        if (message.type === 'done') resolve(message.result);
        else reject(new Error(message.error));
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      cleanup();
      reject(new Error(event.message || 'GIF import worker failed.'));
    };
    worker.onmessageerror = () => {
      cleanup();
      reject(new Error('GIF import worker response could not be read.'));
    };
    worker.postMessage(file);
  });
}
