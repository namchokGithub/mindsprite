import type { Frame } from '@/core/models/frame';
import type { Result } from '@/infrastructure/workers/protocol';
import { useEffect, useRef, useState } from 'react';
import { fitViewport, zoomAround, type Size } from '@/core/workspace/viewport';
import {
  usePixelJobs,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useAnimation } from './animation-context';

/** Draws borrowed worker bitmaps immediately, without storing them in UI state. */
export function AnimationPreview({ onSize }: { onSize: (size: Size) => void }) {
  const a = useAnimation();
  const { session } = useWorkspace();
  const viewport = useWorkspaceSession((s) => s.viewport);
  const checkerboard = useWorkspaceSession((s) => s.checkerboard);
  const tool = useWorkspaceSession((s) => s.tool);
  const pixels = usePixelJobs();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [attempt, setAttempt] = useState(0);
  const [previewState, setPreviewState] = useState({
    key: '',
    ready: false,
    error: '',
  });
  const fitKey = useRef('');
  const [space, setSpace] = useState(false);
  const drag = useRef<{
    x: number;
    y: number;
    originX: number;
    originY: number;
  } | null>(null);
  const key = a.animation?.id ?? '';
  const ready = previewState.key === key && previewState.ready;
  const error = previewState.key === key ? previewState.error : '';
  const [renderRevision, redraw] = useState(0);
  const jobs = useRef<{
    controller: AbortController;
    pending: Map<Frame, Promise<Result<ImageBitmap>>>;
  } | null>(null);
  useEffect(() => {
    const scope = {
      controller: new AbortController(),
      pending: new Map<Frame, Promise<Result<ImageBitmap>>>(),
    };
    jobs.current = scope;
    return () => {
      scope.controller.abort();
      scope.pending.clear();
      jobs.current = null;
    };
  }, [key, pixels]);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      const next = {
        width: Math.max(1, node.clientWidth),
        height: Math.max(1, node.clientHeight),
      };
      setSize(next);
      onSize(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onSize]);
  useEffect(() => () => session.getState().setFitTarget(null), [session]);
  useEffect(() => {
    let stale = false;
    const scope = jobs.current;
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || !scope) return;
    const dpi = window.devicePixelRatio || 1;
    if (!a.frame) {
      element.width = Math.ceil(size.width * dpi);
      element.height = Math.ceil(size.height * dpi);
      return;
    }
    const frame = a.frame;
    const cached = pixels.peekFrame(frame);
    let task = cached
      ? Promise.resolve<Result<ImageBitmap>>({ status: 'done', output: cached })
      : scope.pending.get(frame);
    if (!task) {
      // Keep at most two preview jobs in flight. Let slow jobs populate the cache
      // instead of cancelling them at every animation tick or pointer movement.
      if (scope.pending.size >= 2) {
        void Promise.race(scope.pending.values()).then(() => {
          if (!stale && !scope.controller.signal.aborted) redraw((n) => n + 1);
        });
        return () => {
          stale = true;
        };
      }
      task = pixels.renderFrame(frame, { signal: scope.controller.signal });
      scope.pending.set(frame, task);
      void task.finally(() => scope.pending.delete(frame));
    }
    void task.then((result) => {
      if (stale || scope.controller.signal.aborted) return;
      if (result.status === 'failed') {
        setPreviewState({ key, ready: false, error: result.error.message });
        return;
      }
      if (result.status !== 'done') return;
      setPreviewState({ key, ready: true, error: '' });
      const bitmap = result.output;
      session
        .getState()
        .setFitTarget({ width: bitmap.width, height: bitmap.height });
      if (fitKey.current !== key && size.width > 1 && size.height > 1) {
        fitKey.current = key;
        session.getState().setViewport(fitViewport(size, bitmap));
      }
      element.width = Math.ceil(size.width * dpi);
      element.height = Math.ceil(size.height * dpi);
      context.setTransform(
        dpi * viewport.scale,
        0,
        0,
        dpi * viewport.scale,
        dpi * viewport.x,
        dpi * viewport.y,
      );
      context.imageSmoothingEnabled = false;
      context.drawImage(bitmap, 0, 0);
    });
    return () => {
      stale = true;
    };
  }, [a.frame, pixels, session, size, viewport, key, attempt, renderRevision]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const state = session.getState();
      state.setViewport(
        zoomAround(
          state.viewport,
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
          state.viewport.scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1),
        ),
      );
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [session]);
  return (
    <div
      ref={host}
      className={cn(
        'workspace-canvas',
        checkerboard && 'workspace-checkerboard',
      )}
      tabIndex={0}
      role="region"
      aria-label="Animation preview"
      onBlur={() => {
        setSpace(false);
        drag.current = null;
      }}
      onKeyUp={(e) => {
        if (e.key === ' ') {
          e.preventDefault();
          setSpace(false);
        }
      }}
      onKeyDown={(e) => {
        if (
          e.target !== e.currentTarget ||
          e.nativeEvent.isComposing ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey
        )
          return;
        const k = e.key.toLowerCase();
        const state = session.getState();
        if (k === ' ') {
          e.preventDefault();
          setSpace(true);
        } else if (k === 'h' || k === 'v') {
          e.preventDefault();
          state.setTool(k === 'h' ? 'hand' : 'select');
        } else if (k === 'f' && state.fitTarget) {
          e.preventDefault();
          state.setViewport(fitViewport(size, state.fitTarget));
        } else if (['+', '=', '-'].includes(k)) {
          e.preventDefault();
          state.setViewport(
            zoomAround(
              state.viewport,
              { x: size.width / 2, y: size.height / 2 },
              state.viewport.scale * (k === '-' ? 1 / 1.2 : 1.2),
            ),
          );
        }
      }}
      onPointerDown={(e) => {
        if (e.target !== canvas.current) return;
        host.current?.focus();
        if (tool !== 'hand' && !space) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          originX: viewport.x,
          originY: viewport.y,
        };
      }}
      onPointerMove={(e) => {
        if (drag.current)
          session.getState().setViewport({
            ...session.getState().viewport,
            x: drag.current.originX + e.clientX - drag.current.x,
            y: drag.current.originY + e.clientY - drag.current.y,
          });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <canvas
        ref={canvas}
        className="absolute inset-0 size-full"
        aria-label="Rendered animation"
        style={{
          cursor: tool === 'hand' || space ? 'grab' : 'default',
          touchAction: 'none',
        }}
      />
      {!a.frame && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          {a.status === 'error'
            ? 'Animations could not be loaded. Retry in the Inspector.'
            : a.animation
              ? 'Add frames to this animation in the Inspector.'
              : 'Create a collection and animation in the Inspector to begin.'}
        </div>
      )}
      {a.frame && !ready && !error && (
        <p
          role="status"
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
        >
          Preparing frame preview…
        </p>
      )}
      {a.frame && error && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/90 p-6"
          role="alert"
        >
          <p>Preview unavailable: {error}</p>
          <Button onClick={() => setAttempt((n) => n + 1)}>
            Retry preview
          </Button>
        </div>
      )}
      <span className="sr-only" role="status">
        {a.frame && ready && !error ? 'Animation preview ready' : ''}
      </span>
    </div>
  );
}
