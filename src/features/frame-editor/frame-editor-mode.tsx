import { useEffect, useMemo, useRef } from 'react';
import type Konva from 'konva';
import { Circle, Layer, Line, Rect } from 'react-konva';
import { Layers2 } from 'lucide-react';
import type { Frame } from '@/core/models/frame';
import { fitViewport } from '@/core/workspace/viewport';
import { FrameImage } from '@/features/workspace/frame-image';
import { isShortcutBlocked } from '@/features/workspace/keyboard';
import {
  useFrames,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { Button } from '@/shared/components/ui/button';
import { useFrameEditor, withDraft } from './draft';
import { useFrameSize } from './use-frame-size';

export { Inspector } from './frame-inspector';

/**
 * Ghost toggle. While mounted (Frame Editor is open) it keeps the canvas on
 * the active frame's source image, so the Konva stage renders, and makes Esc
 * cancel a pending preview. Closing the mode discards the preview.
 */
export function Toolbar() {
  const { session } = useWorkspace();
  const { activeFrame } = useFrames();
  const ghost = useFrameEditor((state) => state.ghost);
  const toggleGhost = useFrameEditor((state) => state.toggleGhost);
  const sourceId = activeFrame?.sourceAssetId ?? null;
  useEffect(() => {
    const state = session.getState();
    if (sourceId && state.selectedId !== sourceId)
      state.select(sourceId, state.viewport);
  }, [session, sourceId]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isShortcutBlocked(event)) return;
      const { draft, setDraft } = useFrameEditor.getState();
      if (!draft) return;
      event.preventDefault();
      setDraft(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      useFrameEditor.getState().setDraft(null);
    };
  }, []);
  return (
    <Button
      variant={ghost ? 'outline' : 'ghost'}
      size="sm"
      aria-pressed={ghost}
      title="Show the previous frame faintly behind the active frame"
      onClick={toggleGhost}
    >
      <Layers2 aria-hidden="true" />
      Onion skin
    </Button>
  );
}

const cssColor = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function FrameCanvas({
  frame,
  previous,
}: {
  frame: Frame;
  previous: Frame | null;
}) {
  const { session } = useWorkspace();
  const scale = useWorkspaceSession((state) => state.viewport.scale);
  const layer = useRef<Konva.Layer>(null);
  const size = useFrameSize(frame);
  const width = size?.width;
  const height = size?.height;
  // Fit the frame canvas when it opens or its size changes.
  useEffect(() => {
    const host = layer.current
      ?.getStage()
      ?.container()
      .closest<HTMLElement>('.workspace-canvas');
    if (!host || !width || !height) return;
    session.getState().setFitTarget({ width, height });
    session
      .getState()
      .setViewport(
        fitViewport(
          { width: host.clientWidth, height: host.clientHeight },
          { width, height },
        ),
      );
  }, [session, width, height]);
  useEffect(() => () => session.getState().setFitTarget(null), [session]);
  const guide = cssColor('--editor-guide');
  return (
    <Layer ref={layer} listening={false} imageSmoothingEnabled={false}>
      {/* Hides the source image: this mode shows one frame at a time. */}
      <Rect
        x={-50_000}
        y={-50_000}
        width={100_000}
        height={100_000}
        fill={cssColor('--canvas-background')}
      />
      {size && (
        <Rect
          width={size.width}
          height={size.height}
          fill={cssColor('--canvas-checker-dark')}
        />
      )}
      {previous && <FrameImage frame={previous} opacity={0.3} />}
      <FrameImage frame={frame} />
      {size && (
        <>
          <Rect
            width={size.width}
            height={size.height}
            stroke={guide}
            strokeWidth={1}
            strokeScaleEnabled={false}
          />
          <Line
            points={[size.width / 2, 0, size.width / 2, size.height]}
            stroke={guide}
            strokeWidth={1}
            opacity={0.5}
            strokeScaleEnabled={false}
          />
          <Circle
            x={size.width * (frame.pivot?.x ?? 0.5)}
            y={size.height * (frame.pivot?.y ?? 1)}
            radius={4 / scale}
            fill={cssColor('--editor-pivot')}
          />
        </>
      )}
    </Layer>
  );
}

/**
 * The active frame on its placement canvas, with any pending alignment
 * applied, over an opaque background. Guides show the canvas bounds, the
 * vertical center and the bottom-center pivot.
 */
export function CanvasOverlay() {
  const { frames, activeFrame } = useFrames();
  const draft = useFrameEditor((state) => state.draft);
  const ghost = useFrameEditor((state) => state.ghost);
  const preview = useMemo(() => withDraft(frames, draft), [frames, draft]);
  if (!activeFrame) return null;
  const index = frames.indexOf(activeFrame);
  return (
    <FrameCanvas
      frame={preview[index]!}
      previous={ghost && index > 0 ? preview[index - 1]! : null}
    />
  );
}
