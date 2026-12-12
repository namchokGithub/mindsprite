import { throwIfAborted } from '../../core/export/export-settings';

export type CodecRequest =
  | {
      kind: 'gif-start';
      width: number;
      height: number;
      fps: number;
      once: boolean;
    }
  | {
      kind: 'gif-frame';
      data: Uint8ClampedArray<ArrayBuffer>;
      durationMs?: number;
    }
  | {
      kind: 'animation-start';
      format: 'apng' | 'animated-webp';
      width: number;
      height: number;
      count: number;
      once: boolean;
    }
  | {
      kind: 'animation-frame';
      data: Uint8ClampedArray<ArrayBuffer> | Uint8Array<ArrayBuffer>;
      durationMs: number;
    }
  | { kind: 'animation-finish' }
  | { kind: 'gif-finish' }
  | { kind: 'zip'; files: Record<string, Uint8Array<ArrayBuffer>> };
type CodecResponse =
  | { kind: 'ready' }
  | { kind: 'done'; bytes: Uint8Array<ArrayBuffer> }
  | { kind: 'error'; message: string };
/** A single incremental encoder; abort immediately terminates CPU-bound work. */
export function createWorkerCodec(signal?: AbortSignal) {
  throwIfAborted(signal);
  const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), {
    type: 'module',
    name: 'mindsprite-export',
  });
  let pending: {
    resolve: (bytes: Uint8Array<ArrayBuffer> | null) => void;
    reject: (error: Error) => void;
  } | null = null;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    worker.terminate();
    signal?.removeEventListener('abort', abort);
    pending?.reject(new DOMException('Export cancelled.', 'AbortError'));
    pending = null;
  };
  const abort = () => stop();
  signal?.addEventListener('abort', abort, { once: true });
  worker.onmessage = (event: MessageEvent<CodecResponse>) => {
    const target = pending;
    pending = null;
    if (!target) return;
    const message = event.data;
    if (message.kind === 'error') target.reject(new Error(message.message));
    else target.resolve(message.kind === 'done' ? message.bytes : null);
  };
  const fail = () => {
    pending?.reject(
      new Error('Export encoder stopped unexpectedly. Try again.'),
    );
    pending = null;
    stop();
  };
  worker.onerror = fail;
  worker.onmessageerror = fail;
  return {
    send(
      message: CodecRequest,
      transfers: Transferable[] = [],
    ): Promise<Uint8Array<ArrayBuffer> | null> {
      throwIfAborted(signal);
      if (stopped)
        return Promise.reject(new Error('Export encoder is closed.'));
      if (pending)
        return Promise.reject(new Error('The export encoder is busy.'));
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        try {
          worker.postMessage(message, transfers);
        } catch (error) {
          pending = null;
          reject(error);
        }
      });
    },
    dispose: stop,
  };
}
