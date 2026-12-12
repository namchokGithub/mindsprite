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
