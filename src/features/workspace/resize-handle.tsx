import { useRef } from 'react';
import { MAX_PANEL_WIDTH, MIN_PANEL_WIDTH } from '../../core/workspace/layout';

export function ResizeHandle({
  name,
  side,
  width,
  onResize,
}: {
  name: string;
  side: 'left' | 'right';
  width: number;
  onResize: (width: number) => void;
}) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const change = (value: number) =>
    onResize(
      Math.round(Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, value))),
    );
  const direction = side === 'left' ? 1 : -1;
  return (
    <div
      className={`workspace-resize workspace-resize-${side}`}
      role="separator"
      tabIndex={0}
      aria-label={`Resize ${name}`}
      aria-orientation="vertical"
      aria-valuemin={MIN_PANEL_WIDTH}
      aria-valuemax={MAX_PANEL_WIDTH}
      aria-valuenow={width}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current = { x: event.clientX, width };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (drag.current)
          change(
            drag.current.width + (event.clientX - drag.current.x) * direction,
          );
      }}
      onPointerUp={(event) => {
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          change(width + (event.key === 'ArrowRight' ? 10 : -10) * direction);
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          change(event.key === 'Home' ? MIN_PANEL_WIDTH : MAX_PANEL_WIDTH);
        }
      }}
    />
  );
}
