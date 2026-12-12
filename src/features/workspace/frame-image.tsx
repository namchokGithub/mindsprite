import { useEffect, useRef } from 'react';
import type Konva from 'konva';
import { Shape } from 'react-konva';
import type { Frame } from '@/core/models/frame';
import { usePixelJobs } from './workspace-context';

type ShapeProps = Omit<
  Konva.ShapeConfig,
  'sceneFunc' | 'hitFunc' | 'width' | 'height'
>;

/**
 * Draws a rendered frame at its natural size. Each draw borrows the bitmap
 * from the pixel cache; on a miss it requests a render and redraws when done.
 * It keeps no bitmap reference, so an evicted bitmap is never drawn.
 */
export function FrameImage({ frame, ...props }: { frame: Frame } & ShapeProps) {
  const pixels = usePixelJobs();
  const requested = useRef<Frame | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );
  const request = (node: Konva.Shape) => {
    if (requested.current === frame) return;
    requested.current = frame;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    void pixels
      .renderFrame(frame, { signal: current.signal })
      .then((result) => {
        if (current.signal.aborted || result.status !== 'done') return;
        requested.current = null;
        node.size({ width: result.output.width, height: result.output.height });
        node.getLayer()?.batchDraw();
      });
  };
  return (
    <Shape
      {...props}
      sceneFunc={(context, node) => {
        const bitmap = pixels.peekFrame(frame);
        if (bitmap) context.drawImage(bitmap, 0, 0);
        else request(node);
      }}
      hitFunc={(context, node) => {
        context.beginPath();
        context.rect(0, 0, node.width(), node.height());
        context.closePath();
        context.fillStrokeShape(node);
      }}
    />
  );
}
