import {
  decodeProjectArchive,
  encodeProjectArchive,
} from '../../core/archive/archive-codec';
import type { ProjectSnapshot } from '../../core/archive/project-archive';
export type ArchiveRequest =
  { type: 'create'; snapshot: ProjectSnapshot } | { type: 'read'; blob: Blob };
export type ArchiveResponse =
  | { type: 'progress'; fraction: number }
  | { type: 'done'; value: ProjectSnapshot | Blob }
  | { type: 'error'; message: string };
self.onmessage = async (event: MessageEvent<ArchiveRequest>) => {
  const options = {
    onProgress: (fraction: number) =>
      self.postMessage({ type: 'progress', fraction }),
  };
  try {
    const request = event.data;
    const value =
      request.type === 'create'
        ? await encodeProjectArchive(request.snapshot, options)
        : await decodeProjectArchive(request.blob, options);
    self.postMessage({ type: 'done', value });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Project archive processing failed.',
    });
  }
};
