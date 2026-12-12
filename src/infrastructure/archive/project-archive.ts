import {
  checkArchiveAbort,
  type ArchiveOptions,
  type ProjectSnapshot,
} from '../../core/archive/project-archive';
import type { ArchiveRequest, ArchiveResponse } from './archive.worker';

function processArchive(
  request: ArchiveRequest,
  options: ArchiveOptions,
): Promise<ProjectSnapshot | Blob> {
  checkArchiveAbort(options.signal);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), {
      type: 'module',
      name: 'mindsprite-archive',
    });
    const finish = (error?: Error, value?: ProjectSnapshot | Blob) => {
      worker.terminate();
      options.signal?.removeEventListener('abort', cancel);
      if (error) reject(error);
      else if (value) resolve(value);
    };
    const cancel = () =>
      finish(new DOMException('Operation cancelled.', 'AbortError'));
    options.signal?.addEventListener('abort', cancel, { once: true });
    worker.onerror = (event) => {
      event.preventDefault();
      finish(new Error(event.message || 'Archive worker could not start.'));
    };
    worker.onmessageerror = () =>
      finish(new Error('Archive worker result could not be read.'));
    worker.onmessage = (event: MessageEvent<ArchiveResponse>) => {
      const message = event.data;
      if (message.type === 'progress') options.onProgress?.(message.fraction);
      else if (message.type === 'error') finish(new Error(message.message));
      else finish(undefined, message.value);
    };
    try {
      worker.postMessage(request);
    } catch (error) {
      finish(
        error instanceof Error
          ? error
          : new Error('Archive worker could not receive project data.'),
      );
    }
  });
}
export async function createProjectArchive(
  snapshot: ProjectSnapshot,
  options: ArchiveOptions = {},
): Promise<Blob> {
  const value = await processArchive({ type: 'create', snapshot }, options);
  if (!(value instanceof Blob))
    throw new Error('Archive worker returned an invalid backup.');
  return value;
}
export async function readProjectArchive(
  blob: Blob,
  options: ArchiveOptions = {},
): Promise<ProjectSnapshot> {
  const value = await processArchive({ type: 'read', blob }, options);
  if (value instanceof Blob)
    throw new Error('Archive worker returned an invalid project.');
  return value;
}
