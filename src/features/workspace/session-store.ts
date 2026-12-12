import { createStore } from 'zustand/vanilla';
import type { Size, Viewport } from '../../core/workspace/viewport';
import {
  EMPTY_SELECTION,
  selectFrame,
  type FrameSelection,
  type SelectGesture,
} from '../../core/workspace/frame-selection';
import type { EditorModeId } from './editor-modes';

interface WorkspaceSession {
  mode: EditorModeId;
  selectedId: string | null;
  frameSelection: FrameSelection;
  tool: 'select' | 'hand';
  checkerboard: boolean;
  viewport: Viewport;
  /** Content size Fit uses instead of the source image, set by frame modes. */
  fitTarget: Size | null;
  setMode: (mode: EditorModeId) => void;
  select: (id: string, viewport: Viewport) => void;
  /** `orderedIds` is the current frame order, for ranges and pruning. */
  selectFrame: (
    id: string,
    gesture: SelectGesture,
    orderedIds: readonly string[],
  ) => void;
  setFrameSelection: (selection: FrameSelection) => void;
  setTool: (tool: 'select' | 'hand') => void;
  setViewport: (viewport: Viewport) => void;
  setFitTarget: (fitTarget: Size | null) => void;
  toggleCheckerboard: () => void;
}

// A store instance belongs to one mounted project; it contains no image buffers.
export function createWorkspaceSession() {
  return createStore<WorkspaceSession>((set) => ({
    mode: 'source',
    selectedId: null,
    frameSelection: EMPTY_SELECTION,
    tool: 'select',
    checkerboard: true,
    viewport: { x: 0, y: 0, scale: 1 },
    fitTarget: null,
    setMode: (mode) => set({ mode }),
    select: (selectedId, viewport) => set({ selectedId, viewport }),
    selectFrame: (id, gesture, orderedIds) =>
      set((state) => ({
        frameSelection: selectFrame(
          state.frameSelection,
          orderedIds,
          id,
          gesture,
        ),
      })),
    setFrameSelection: (frameSelection) => set({ frameSelection }),
    setTool: (tool) => set({ tool }),
    setViewport: (viewport) => set({ viewport }),
    setFitTarget: (fitTarget) => set({ fitTarget }),
    toggleCheckerboard: () =>
      set((state) => ({ checkerboard: !state.checkerboard })),
  }));
}

export type WorkspaceSessionStore = ReturnType<typeof createWorkspaceSession>;
