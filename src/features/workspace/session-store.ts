import { createStore } from 'zustand/vanilla';
import type { Viewport } from '../../core/workspace/viewport';

interface WorkspaceSession {
  selectedId: string | null;
  tool: 'select' | 'hand';
  checkerboard: boolean;
  viewport: Viewport;
  select: (id: string, viewport: Viewport) => void;
  setTool: (tool: 'select' | 'hand') => void;
  setViewport: (viewport: Viewport) => void;
  toggleCheckerboard: () => void;
}

// A store instance belongs to one mounted project; it contains no image buffers.
export function createWorkspaceSession() {
  return createStore<WorkspaceSession>((set) => ({
    selectedId: null,
    tool: 'select',
    checkerboard: true,
    viewport: { x: 0, y: 0, scale: 1 },
    select: (selectedId, viewport) => set({ selectedId, viewport }),
    setTool: (tool) => set({ tool }),
    setViewport: (viewport) => set({ viewport }),
    toggleCheckerboard: () =>
      set((state) => ({ checkerboard: !state.checkerboard })),
  }));
}
