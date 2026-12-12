import { describe, expect, it } from 'vitest';
import {
  createRgbaBuffer,
  type RgbaBuffer,
} from '../../core/image/rgba-buffer';
import { runJob, toJobError } from './jobs';

/** 4×2 image: pixel (x, y) has red = 10x + y and full alpha. */
function sheet(): RgbaBuffer {
  const buffer = createRgbaBuffer(4, 2);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 4; x++) {
      buffer.data.set([10 * x + y, 0, 0, 255], (y * 4 + x) * 4);
    }
  }
  return buffer;
}

const red = (buffer: RgbaBuffer) =>
  Array.from({ length: buffer.width * buffer.height }, (_, p) =>
    buffer.data[p * 4 + 3] ? buffer.data[p * 4] : null,
  );

describe('worker jobs', () => {
  it('renders a frame from its source rect, edits, and placement', async () => {
    const output = await runJob(
      'render-frame',
      {
        source: { kind: 'pixels', pixels: sheet() },
        frame: {
          sourceRect: { x: 1, y: 0, width: 2, height: 2 },
          edits: [{ type: 'flip', axis: 'horizontal' }],
          placement: {
            canvasWidth: 3,
            canvasHeight: 2,
            offsetX: 1,
            offsetY: 0,
          },
        },
      },
      {},
    );

    expect([output.width, output.height]).toEqual([3, 2]);
    expect(red(output)).toEqual([null, 20, 10, null, 21, 11]);
  });

  it('reports cancellation as an aborted job error', async () => {
    const error = await runJob(
      'auto-slice',
      { source: { kind: 'pixels', pixels: sheet() }, params: {} },
      { signal: { aborted: true } },
    ).catch((e: unknown) => e);

    expect(toJobError(error).code).toBe('aborted');
  });
});
