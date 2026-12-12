import { zipSync } from 'fflate';
import { createApngCodec, createAnimatedWebpCodec } from './animated-codec';
import { createGifCodec } from './codec';
import type { CodecRequest } from './worker-codec';

let animation:
  | {
      frame(data: Uint8Array | Uint8ClampedArray, durationMs: number): void;
      finish(): Uint8Array<ArrayBuffer>;
    }
  | undefined;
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
      gif.frame(message.data, message.durationMs);
      self.postMessage({ kind: 'ready' });
    } else if (message.kind === 'gif-finish') {
      if (!gif) throw new Error('GIF encoder has not started.');
      const bytes = gif.finish();
      gif = undefined;
      self.postMessage({ kind: 'done', bytes }, { transfer: [bytes.buffer] });
    } else if (message.kind === 'animation-start') {
      if (message.format === 'apng') {
        const codec = createApngCodec(
          message.width,
          message.height,
          message.count,
          message.once,
        );
        animation = {
          frame(data, durationMs) {
            codec.frame(
              new Uint8ClampedArray(
                data.buffer,
                data.byteOffset,
                data.byteLength,
              ),
              durationMs,
            );
          },
          finish: () => codec.finish(),
        };
      } else {
        const codec = createAnimatedWebpCodec(
          message.width,
          message.height,
          message.count,
          message.once,
        );
        animation = {
          frame(data, durationMs) {
            codec.frame(
              new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
              durationMs,
            );
          },
          finish: () => codec.finish(),
        };
      }
      self.postMessage({ kind: 'ready' });
    } else if (message.kind === 'animation-frame') {
      if (!animation) throw new Error('Animation encoder has not started.');
      animation.frame(message.data, message.durationMs);
      self.postMessage({ kind: 'ready' });
    } else if (message.kind === 'animation-finish') {
      if (!animation) throw new Error('Animation encoder has not started.');
      const bytes = animation.finish();
      animation = undefined;
      self.postMessage({ kind: 'done', bytes }, { transfer: [bytes.buffer] });
    } else {
      const bytes = zipSync(message.files, { level: 0 });
      self.postMessage({ kind: 'done', bytes }, { transfer: [bytes.buffer] });
    }
  } catch (error) {
    gif = undefined;
    animation = undefined;
    self.postMessage({
      kind: 'error',
      message: error instanceof Error ? error.message : 'Encoding failed.',
    });
  }
};
