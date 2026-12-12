import { useEffect, useState } from 'react';
import type { Frame } from '@/core/models/frame';
import type { CanvasSize } from '@/core/sprite/alignment';
import { usePixelJobs } from '@/features/workspace/workspace-context';

/**
 * The frame's output size: its placement canvas, or the rendered size when it
 * has no placement. Null until an unplaced frame has rendered.
 */
export function useFrameSize(frame: Frame): CanvasSize | null {
  const pixels = usePixelJobs();
  const [rendered, setRendered] = useState<{
    frame: Frame;
    size: CanvasSize;
  } | null>(null);
  const placed = frame.placement !== null;
  useEffect(() => {
    if (placed) return;
    const controller = new AbortController();
    void pixels
      .renderFrame(frame, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted || result.status !== 'done') return;
        const { width, height } = result.output;
        setRendered({ frame, size: { width, height } });
      });
    return () => controller.abort();
  }, [frame, placed, pixels]);
  if (frame.placement)
    return {
      width: frame.placement.canvasWidth,
      height: frame.placement.canvasHeight,
    };
  return rendered?.frame === frame ? rendered.size : null;
}
