import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { useStore } from 'zustand';
import type { FrameHistory } from '../../core/history/frame-history';
import type { Frame } from '../../core/models/frame';
import type { AssetMetadata, Project } from '../../core/models/project';
import {
  pruneSelection,
  type FrameSelection,
  type SelectGesture,
} from '../../core/workspace/frame-selection';
import type { FrameCommands } from './frame-commands';
import type { WorkspaceSessionStore } from './session-store';
import type { WorkspacePixels } from './workspace-pixels';

export type FramesQuery =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; frames: Frame[] };

export interface WorkspaceContextValue {
  project: Project;
  assets: AssetMetadata[];
  session: WorkspaceSessionStore;
  framesQuery: FramesQuery;
  retryFrames: () => void;
  commands: FrameCommands;
  history: FrameHistory;
  pixels: WorkspacePixels;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace needs a WorkspaceProvider.');
  return value;
}

type Session = ReturnType<WorkspaceSessionStore['getState']>;

/** Reads per-project session state: mode, selection, tool, viewport. */
export function useWorkspaceSession<T>(selector: (state: Session) => T): T {
  return useStore(useWorkspace().session, selector);
}

const NO_FRAMES: Frame[] = [];

/** Project frames in order, with the selection pruned to existing frames. */
export function useFrames() {
  const { framesQuery, retryFrames, session } = useWorkspace();
  const frames =
    framesQuery.status === 'ready' ? framesQuery.frames : NO_FRAMES;
  const stored = useStore(session, (state) => state.frameSelection);
  const selectInStore = useStore(session, (state) => state.selectFrame);
  const orderedIds = useMemo(() => frames.map((frame) => frame.id), [frames]);
  const selection: FrameSelection = useMemo(
    () => pruneSelection(stored, orderedIds),
    [stored, orderedIds],
  );
  return {
    status: framesQuery.status,
    frames,
    selection,
    /** The active frame (inspector target), or null. */
    activeFrame:
      frames.find((frame) => frame.id === selection.activeId) ?? null,
    selectedFrames: frames.filter((frame) => selection.ids.has(frame.id)),
    select: (id: string, gesture: SelectGesture = 'replace') =>
      selectInStore(id, gesture, orderedIds),
    retry: retryFrames,
  };
}

export function useFrameCommands(): FrameCommands {
  return useWorkspace().commands;
}

export function useFrameHistory() {
  const { history } = useWorkspace();
  const snapshot = useSyncExternalStore(history.subscribe, history.getSnapshot);
  return { ...snapshot, undo: history.undo, redo: history.redo };
}

export function usePixelJobs(): WorkspacePixels {
  return useWorkspace().pixels;
}
