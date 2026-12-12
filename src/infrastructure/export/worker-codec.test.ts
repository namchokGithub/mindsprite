// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createWorkerCodec } from './worker-codec';

afterEach(() => vi.unstubAllGlobals());
it('terminates a busy CPU encoder and rejects its waiting caller on cancellation', async () => {
  const terminate = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate;
      postMessage = postMessage;
    },
  );
  const controller = new AbortController();
  const codec = createWorkerCodec(controller.signal);
  const pending = codec.send({
    kind: 'gif-start',
    width: 1,
    height: 1,
    fps: 12,
    once: false,
  });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(terminate).toHaveBeenCalledTimes(1);
  expect(postMessage).toHaveBeenCalledTimes(1);
  codec.dispose();
  expect(terminate).toHaveBeenCalledTimes(1);
});

it('fails a crashed encoder once and lets a fresh operation finish on a new worker', async () => {
  const workers: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: MessageEvent<{ kind: 'ready' }>) => void) | null = null;
    onmessageerror: (() => void) | null = null;
    terminate = vi.fn();
    postMessage = vi.fn();
    constructor() {
      workers.push(this);
    }
  }
  vi.stubGlobal('Worker', FakeWorker);
  const failed = createWorkerCodec();
  const waiting = failed.send({
    kind: 'gif-start',
    width: 1,
    height: 1,
    fps: 12,
    once: false,
  });
  workers[0]!.onmessageerror?.();
  await expect(waiting).rejects.toThrow('stopped unexpectedly');
  await expect(failed.send({ kind: 'gif-finish' })).rejects.toThrow('closed');
  failed.dispose();
  expect(workers[0]!.terminate).toHaveBeenCalledTimes(1);
  const retry = createWorkerCodec();
  const ready = retry.send({
    kind: 'gif-start',
    width: 1,
    height: 1,
    fps: 12,
    once: false,
  });
  workers[1]!.onmessage?.(
    new MessageEvent('message', { data: { kind: 'ready' } }),
  );
  await expect(ready).resolves.toBeNull();
  retry.dispose();
  expect(workers[1]!.terminate).toHaveBeenCalledTimes(1);
});
