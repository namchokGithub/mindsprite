import { useEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Layer, Rect } from 'react-konva';
import type { Frame } from '@/core/models/frame';
import { fitViewport } from '@/core/workspace/viewport';
import { FrameImage } from '@/features/workspace/frame-image';
import {
  usePixelJobs,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { checkerTile, cssToken, readPixel } from './canvas-pixels';
import { useDraft, useEditorDispatch } from './editor-store';

const COVER = 1e6;

/**
 * Covers the source image and draws the active frame at the stage origin:
 * the original while comparing, the stored edits plus a valid draft
 * otherwise. Crop drafts are drawn as a rectangle over the stored frame.
 */
export function FrameOverlay({ frame }: { frame: Frame }) {
  const { session } = useWorkspace();
  const pixels = usePixelJobs();
  const dispatch = useEditorDispatch();
  const viewport = useWorkspaceSession((state) => state.viewport);
  const tool = useWorkspaceSession((state) => state.tool);
  const checkerboard = useWorkspaceSession((state) => state.checkerboard);
  const { state, size, ready, edit, issues, identity } = useDraft(frame);
  const { comparing, picking, canvasMode } = state;
  const cropping = !canvasMode && state.kind === 'crop' && ready && !comparing;
  const marking =
    !canvasMode &&
    ['crop', 'erase', 'restore'].includes(state.kind) &&
    ready &&
    !comparing;
  const layer = useRef<Konva.Layer>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const showDraft =
    !canvasMode &&
    !comparing &&
    !cropping &&
    ready &&
    !identity &&
    issues.length === 0;
  const showPlacement = canvasMode && !comparing && frame.placement !== null;
  const target = useMemo(
    () => ({
      ...frame,
      placement: showPlacement ? frame.placement : null,
      edits: comparing ? [] : showDraft ? [...frame.edits, edit] : frame.edits,
    }),
    [frame, showPlacement, comparing, showDraft, edit],
  );
  const shown = usePreview(target);

  const width =
    showPlacement && frame.placement ? frame.placement.canvasWidth : size.width;
  const height =
    showPlacement && frame.placement
      ? frame.placement.canvasHeight
      : size.height;
  useEffect(() => {
    session.getState().setFitTarget({ width, height });
    const stage = layer.current?.getStage();
    if (stage)
      session
        .getState()
        .setViewport(fitViewport(stage.size(), { width, height }));
  }, [session, frame.id, width, height]);
  useEffect(() => () => session.getState().setFitTarget(null), [session]);

  useEffect(() => {
    const container = layer.current?.getStage()?.container();
    if (!container || tool !== 'select' || !(picking || marking)) return;
    container.style.cursor = 'crosshair';
    return () => {
      container.style.cursor = '';
    };
  }, [tool, picking, marking]);

  useEffect(() => {
    const end = () => (drag.current = null);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, []);

  const pointer = () => layer.current?.getRelativePointerPosition() ?? null;
  const clampEdge = (value: number, max: number) =>
    Math.min(max, Math.max(0, Math.round(value)));
  const pickAt = async (x: number, y: number) => {
    const result = await pixels.renderFrame({ ...frame, placement: null });
    if (result.status !== 'done') return;
    try {
      dispatch({ type: 'pick', color: readPixel(result.output, x, y) });
    } catch {
      dispatch({ type: 'picking', picking: false });
    }
  };

  return (
    <Layer
      ref={layer}
      imageSmoothingEnabled={false}
      onPointerDown={(event) => {
        const stage = layer.current?.getStage();
        const point = pointer();
        if (!point || event.evt.button !== 0 || tool !== 'select') return;
        if (stage?.draggable()) return;
        if (picking) {
          const x = Math.floor(point.x);
          const y = Math.floor(point.y);
          if (x >= 0 && y >= 0 && x < width && y < height) void pickAt(x, y);
          return;
        }
        if (marking)
          drag.current = {
            x: clampEdge(point.x, width),
            y: clampEdge(point.y, height),
          };
      }}
      onPointerMove={() => {
        const start = drag.current;
        const point = pointer();
        if (!start || !point) return;
        const x = clampEdge(point.x, width);
        const y = clampEdge(point.y, height);
        if (x === start.x || y === start.y) return;
        dispatch({
          type: 'set',
          edit: {
            type:
              state.kind === 'erase'
                ? 'erase'
                : state.kind === 'restore'
                  ? 'restore'
                  : 'crop',
            rect: {
              x: Math.min(start.x, x),
              y: Math.min(start.y, y),
              width: Math.abs(x - start.x),
              height: Math.abs(y - start.y),
            },
          },
        });
      }}
    >
      <Rect
        name="image-editor-backdrop"
        x={-COVER}
        y={-COVER}
        width={COVER * 2}
        height={COVER * 2}
        {...(checkerboard
          ? {
              // Konva types allow only images; createPattern also takes canvases.
              fillPatternImage: checkerTile() as unknown as HTMLImageElement,
              fillPatternScaleX: 1 / viewport.scale,
              fillPatternScaleY: 1 / viewport.scale,
            }
          : { fill: cssToken('--canvas-background') })}
      />
      {shown?.id === frame.id && <FrameImage frame={shown} listening={false} />}
      {showPlacement && (
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          stroke={cssToken('--editor-selection')}
          strokeWidth={1}
          strokeScaleEnabled={false}
          dash={[4, 4]}
          listening={false}
        />
      )}
      {marking &&
        (edit.type === 'crop' ||
          edit.type === 'erase' ||
          edit.type === 'restore') && (
          <CropOutline
            rect={edit.rect}
            size={size}
            invalid={issues.length > 0}
          />
        )}
    </Layer>
  );
}

function CropOutline({
  rect,
  size,
  invalid,
}: {
  rect: { x: number; y: number; width: number; height: number };
  size: { width: number; height: number };
  invalid: boolean;
}) {
  const shade = { fill: 'rgba(0, 0, 0, 0.55)', listening: false };
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return (
    <>
      <Rect {...shade} x={0} y={0} width={size.width} height={rect.y} />
      <Rect
        {...shade}
        x={0}
        y={bottom}
        width={size.width}
        height={size.height - bottom}
      />
      <Rect {...shade} x={0} y={rect.y} width={rect.x} height={rect.height} />
      <Rect
        {...shade}
        x={right}
        y={rect.y}
        width={size.width - right}
        height={rect.height}
      />
      <Rect
        x={rect.x}
        y={rect.y}
        width={rect.width}
        height={rect.height}
        stroke={cssToken(invalid ? '--editor-invalid' : '--editor-selection')}
        strokeWidth={1}
        strokeScaleEnabled={false}
        dash={[4, 4]}
        listening={false}
      />
    </>
  );
}

const DEBOUNCE_MS = 120;

/**
 * Renders `target` off the main thread and returns the last frame whose
 * render finished, so the canvas keeps the previous preview while the next
 * one renders. Progress and failures go to the editor store.
 */
function usePreview(target: Frame): Frame | null {
  const pixels = usePixelJobs();
  const dispatch = useEditorDispatch();
  const [shown, setShown] = useState<Frame | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const cached = pixels.peekFrame(target) !== undefined;
    if (!cached)
      dispatch({
        type: 'preview',
        preview: { status: 'rendering', progress: 0 },
      });
    const timer = setTimeout(
      () => {
        void pixels
          .renderFrame(target, {
            signal,
            onProgress: (progress) =>
              dispatch({
                type: 'preview',
                preview: { status: 'rendering', progress },
              }),
          })
          .then((result) => {
            if (signal.aborted) return;
            if (result.status === 'done') {
              setShown(target);
              dispatch({ type: 'preview', preview: { status: 'idle' } });
            } else if (result.status === 'failed')
              dispatch({
                type: 'preview',
                preview: { status: 'failed', message: result.error.message },
              });
          });
      },
      cached ? 0 : DEBOUNCE_MS,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pixels, dispatch, target]);
  return shown;
}
