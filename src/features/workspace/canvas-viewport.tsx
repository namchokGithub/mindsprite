import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import type Konva from 'konva';
import { Stage, Layer, Image as KonvaImage, Rect } from 'react-konva';
import type { Size, Viewport } from '../../core/workspace/viewport';
import { zoomAround } from '../../core/workspace/viewport';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { useCanvasImage } from './use-canvas-image';
import { WorkspaceMessage } from './workspace-message';

class CanvasBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <WorkspaceMessage
        error
        title="Canvas could not start"
        description="Check browser graphics support and try again."
        action={
          <Button
            variant="outline"
            onClick={() => this.setState({ failed: false })}
          >
            Retry canvas
          </Button>
        }
      />
    ) : (
      this.props.children
    );
  }
}

export function CanvasViewport({
  selectedId,
  viewport,
  tool,
  checkerboard,
  onViewport,
  onSize,
  onFit,
  onTool,
  onInspect,
  emptyAction,
  overlay,
}: {
  selectedId: string | null;
  viewport: Viewport;
  tool: 'select' | 'hand';
  checkerboard: boolean;
  onViewport: (viewport: Viewport) => void;
  onSize: (size: Size) => void;
  onFit: () => void;
  onTool: (tool: 'select' | 'hand') => void;
  onInspect: () => void;
  emptyAction: ReactNode;
  /** Konva nodes drawn above the source image layer. */
  overlay?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const [size, setSize] = useState<Size>({ width: 1, height: 1 });
  const [space, setSpace] = useState(false);
  const { state, retry } = useCanvasImage(selectedId);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const resize = () => {
      const next = {
        width: Math.max(1, Math.floor(element.clientWidth)),
        height: Math.max(1, Math.floor(element.clientHeight)),
      };
      setSize(next);
      onSize(next);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onSize]);
  return (
    <div
      ref={host}
      className={cn(
        'workspace-canvas',
        checkerboard && 'workspace-checkerboard',
      )}
      role="region"
      aria-label="Sprite canvas"
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.target instanceof HTMLCanvasElement)
          host.current?.focus({ preventScroll: true });
      }}
      onBlur={() => setSpace(false)}
      onKeyUp={(event) => {
        if (event.key === ' ') {
          event.preventDefault();
          setSpace(false);
        }
      }}
      onKeyDown={(event) => {
        if (
          event.target !== event.currentTarget ||
          event.nativeEvent.isComposing ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          state.status !== 'ready'
        )
          return;
        const key = event.key.toLowerCase();
        if (['+', '=', '-'].includes(key)) {
          event.preventDefault();
          onViewport(
            zoomAround(
              viewport,
              { x: size.width / 2, y: size.height / 2 },
              viewport.scale * (key === '-' ? 1 / 1.2 : 1.2),
            ),
          );
        } else if (key === 'f') {
          event.preventDefault();
          onFit();
        } else if (key === 'h' || key === 'v') {
          event.preventDefault();
          onTool(key === 'h' ? 'hand' : 'select');
        } else if (key === ' ') {
          event.preventDefault();
          setSpace(true);
        }
      }}
    >
      {state.status === 'empty' && (
        <WorkspaceMessage
          title="Choose a source image"
          description="Select an image in the Project Explorer, or import one to begin."
          action={emptyAction}
        />
      )}
      {state.status === 'loading' && (
        <WorkspaceMessage title="Loading image…" />
      )}
      {state.status === 'error' && (
        <WorkspaceMessage
          error
          title="Image unavailable"
          description={state.message}
          action={
            <Button variant="outline" onClick={retry}>
              Retry image
            </Button>
          }
        />
      )}
      {state.status === 'ready' && (
        <CanvasBoundary>
          <Stage
            ref={stage}
            width={size.width}
            height={size.height}
            x={viewport.x}
            y={viewport.y}
            scaleX={viewport.scale}
            scaleY={viewport.scale}
            draggable={tool === 'hand' || space}
            style={{ cursor: tool === 'hand' || space ? 'grab' : 'default' }}
            onWheel={(event) => {
              if (event.evt.deltaY === 0) return;
              event.evt.preventDefault();
              const pointer = stage.current?.getPointerPosition();
              if (pointer)
                onViewport(
                  zoomAround(
                    viewport,
                    pointer,
                    viewport.scale * (event.evt.deltaY < 0 ? 1.1 : 1 / 1.1),
                  ),
                );
            }}
            onDragMove={(event) => {
              if (event.target === stage.current)
                onViewport({
                  ...viewport,
                  x: event.target.x(),
                  y: event.target.y(),
                });
            }}
            onClick={(event) => {
              if (tool === 'select' && event.target.name() === 'source-image')
                onInspect();
            }}
          >
            <Layer imageSmoothingEnabled={false}>
              <KonvaImage
                name="source-image"
                image={state.image}
                width={state.image.naturalWidth}
                height={state.image.naturalHeight}
              />
              <Rect
                x={0}
                y={0}
                width={state.image.naturalWidth}
                height={state.image.naturalHeight}
                stroke="#B5E853"
                strokeWidth={1}
                strokeScaleEnabled={false}
                listening={false}
              />
            </Layer>
            {overlay}
          </Stage>
        </CanvasBoundary>
      )}
      <span className="sr-only" role="status">
        {state.status === 'ready' ? 'Image ready' : ''}
      </span>
    </div>
  );
}
