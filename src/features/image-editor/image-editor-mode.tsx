import { useEffect } from 'react';
import { SplitSquareHorizontal } from 'lucide-react';
import { editedSize } from '@/core/image/frame-edit';
import {
  useFrames,
  usePixelJobs,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';
import { WorkspaceMessage } from '@/features/workspace/workspace-message';
import { Button } from '@/shared/components/ui/button';
import { readPixel } from './canvas-pixels';
import { frameKeyOf } from './edit-draft';
import { EditInspector } from './edit-inspector';
import { useEditor, useEditorDispatch } from './editor-store';
import { FrameOverlay } from './frame-overlay';

/**
 * Keeps the canvas on the active frame's source (the Stage renders only for a
 * selected source) and seeds the draft whenever the frame's pixels change.
 */
function useActiveFrameSync() {
  const { session } = useWorkspace();
  const pixels = usePixelJobs();
  const dispatch = useEditorDispatch();
  const { activeFrame } = useFrames();
  const selectedId = useWorkspaceSession((state) => state.selectedId);
  const sourceId = activeFrame?.sourceAssetId ?? null;
  useEffect(() => {
    if (sourceId && sourceId !== selectedId) {
      const { select, viewport } = session.getState();
      select(sourceId, viewport);
    }
  }, [session, sourceId, selectedId]);

  useEffect(() => {
    if (!activeFrame) return;
    // Seeding is idempotent per key, so a refreshed but equal frame is a no-op.
    const frameKey = frameKeyOf(activeFrame);
    dispatch({
      type: 'seed',
      frameKey,
      size: editedSize(activeFrame.sourceRect, activeFrame.edits),
    });
    const controller = new AbortController();
    void pixels
      .renderFrame(
        { ...activeFrame, placement: null },
        { signal: controller.signal },
      )
      .then((result) => {
        if (controller.signal.aborted || result.status !== 'done') return;
        try {
          const color = readPixel(result.output, 0, 0);
          dispatch({ type: 'corner', frameKey, color });
        } catch {
          // The default color stays; the user can still pick one.
        }
      });
    return () => controller.abort();
  }, [activeFrame, pixels, dispatch]);
}

export function Toolbar() {
  useActiveFrameSync();
  const { activeFrame } = useFrames();
  const comparing = useEditor((state) => state.comparing);
  const dispatch = useEditorDispatch();
  return (
    <Button
      variant={comparing ? 'outline' : 'ghost'}
      size="sm"
      aria-pressed={comparing}
      disabled={!activeFrame}
      title="Show the frame without edits"
      onClick={() => dispatch({ type: 'compare', comparing: !comparing })}
    >
      <SplitSquareHorizontal aria-hidden="true" />
      Original
    </Button>
  );
}

export function Inspector() {
  const { status, frames, activeFrame, selectedFrames, retry } = useFrames();
  const setMode = useWorkspaceSession((state) => state.setMode);
  if (status === 'loading') return <WorkspaceMessage title="Loading frames…" />;
  if (status === 'error')
    return (
      <WorkspaceMessage
        error
        title="Frames unavailable"
        description="Allow local site storage in your browser, then retry."
        action={
          <Button variant="outline" onClick={retry}>
            Retry frames
          </Button>
        }
      />
    );
  if (frames.length === 0)
    return (
      <WorkspaceMessage
        title="No frames yet"
        description="Slice a source image into frames, then clean them up here."
        action={
          <Button variant="outline" onClick={() => setMode('slicer')}>
            Open Slicer
          </Button>
        }
      />
    );
  if (!activeFrame)
    return (
      <WorkspaceMessage
        title="No frame selected"
        description="Select a frame in the frame strip to edit it."
      />
    );
  return (
    <EditInspector
      key={activeFrame.id}
      frame={activeFrame}
      index={frames.indexOf(activeFrame)}
      selected={selectedFrames.map((frame) => ({
        frame,
        index: frames.indexOf(frame),
      }))}
    />
  );
}

/** Renders inside the Konva Stage; return Konva nodes such as a Layer. */
export function CanvasOverlay() {
  const { activeFrame } = useFrames();
  return activeFrame ? <FrameOverlay frame={activeFrame} /> : null;
}
