import { zipSync } from 'fflate';
import { createGifCodec } from './codec';
import type { CodecRequest } from './worker-codec';

let gif: ReturnType<typeof createGifCodec> | undefined;
self.onmessage = (event: MessageEvent<CodecRequest>) => {
  const message = event.data;
  try {
    if (message.kind === 'gif-start') {
      gif = createGifCodec(
        message.width,
        message.height,
        message.fps,
        message.once,
      );
      self.postMessage({ kind: 'ready' });
    } else if (message.kind === 'gif-frame') {
      if (!gif) throw new Error('GIF encoder has not started.');
      gif.frame(message.data);
      self.postMessage({ kind: 'ready' });
    } else if (message.kind === 'gif-finish') {
      if (!gif) throw new Error('GIF encoder has not started.');
      const bytes = gif.finish();
      gif = undefined;
      self.postMessage({ kind: 'done', bytes }, { transfer: [bytes.buffer] });
    } else {
      const bytes = zipSync(message.files, { level: 0 });
      self.postMessage({ kind: 'done', bytes }, { transfer: [bytes.buffer] });
    }
  } catch (error) {
    gif = undefined;
    self.postMessage({
      kind: 'error',
      message: error instanceof Error ? error.message : 'Encoding failed.',
    });
  }
};
