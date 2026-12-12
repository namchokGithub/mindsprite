import { alphaBounds } from '@/core/image/transform';
import type { Frame } from '@/core/models/frame';
import type { MeasuredFrame } from '@/core/sprite/alignment-plan';
import type { WorkspacePixels } from '@/features/workspace/workspace-pixels';

export class MeasureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeasureError';
  }
}

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function scratchContext(): Canvas2D {
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(1, 1)
      : document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new MeasureError('Canvas 2D is not available.');
  return context as Canvas2D;
}

/**
 * Renders each frame without its placement and reads its size and alpha
 * bounds. Bitmaps stay owned by the pixel cache; the scratch canvas is
 * released before returning.
 */
export async function measureFrames(
  pixels: WorkspacePixels,
  frames: readonly Frame[],
  signal: AbortSignal,
): Promise<MeasuredFrame[]> {
  const context = scratchContext();
  try {
    const measured: MeasuredFrame[] = [];
    for (const [index, frame] of frames.entries()) {
      const result = await pixels.renderFrame(
        { ...frame, placement: null },
        { signal },
      );
      if (signal.aborted || result.status === 'cancelled')
        throw new DOMException('Measuring was cancelled.', 'AbortError');
      if (result.status !== 'done')
        throw new MeasureError(
          `Frame ${index + 1} could not be rendered: ${result.error.message}`,
        );
      // The bitmap is borrowed from the cache: read it before the next await.
      const { width, height } = result.output;
      const canvas = context.canvas;
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(result.output, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      measured.push({
        id: frame.id,
        width,
        height,
        bounds: alphaBounds({ width, height, data }),
      });
    }
    return measured;
  } finally {
    context.canvas.width = 0;
    context.canvas.height = 0;
  }
}
