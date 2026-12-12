import { create } from 'zustand';
import type { Frame, FramePlacement } from '@/core/models/frame';
import type { FramePatch } from '@/infrastructure/repositories/frame-repository';

/**
 * A batch alignment the user is previewing. Nothing is stored until Apply,
 * which writes every placement in one undoable update.
 */
export interface AlignmentDraft {
  /** Shown while previewing, e.g. "Bottom-align 4 frames on 32 × 32". */
  summary: string;
  placements: ReadonlyMap<string, FramePlacement>;
}

/** Frames as they would look after Apply; others are returned unchanged. */
export function withDraft<T extends Frame>(
  frames: readonly T[],
  draft: AlignmentDraft | null,
): T[] {
  if (!draft) return [...frames];
  return frames.map((frame) => {
    const placement = draft.placements.get(frame.id);
    return placement ? { ...frame, placement } : frame;
  });
}

function samePlacement(a: FramePlacement | null, b: FramePlacement): boolean {
  return (
    a !== null &&
    a.canvasWidth === b.canvasWidth &&
    a.canvasHeight === b.canvasHeight &&
    a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY
  );
}

/**
 * Update patches for Apply: drafted frames that still exist and whose
 * placement changes, in frame order.
 */
export function draftPatches(
  frames: readonly Frame[],
  draft: AlignmentDraft,
): FramePatch[] {
  return frames.flatMap((frame) => {
    const placement = draft.placements.get(frame.id);
    return placement && !samePlacement(frame.placement, placement)
      ? [{ id: frame.id, placement }]
      : [];
  });
}

interface FrameEditorState {
  draft: AlignmentDraft | null;
  /** Shows the previous frame faintly behind the active one. */
  ghost: boolean;
  /** Last strip action result or error, announced in the strip header. */
  notice: string;
  setDraft: (draft: AlignmentDraft | null) => void;
  toggleGhost: () => void;
  setNotice: (notice: string) => void;
}

/**
 * Frame Editor session state shared by its toolbar, inspector, overlay and
 * strip slots. The toolbar clears the draft when the mode closes.
 */
export const useFrameEditor = create<FrameEditorState>((set) => ({
  draft: null,
  ghost: true,
  notice: '',
  setDraft: (draft) => set({ draft }),
  toggleGhost: () => set((state) => ({ ghost: !state.ghost })),
  setNotice: (notice) => set({ notice }),
}));
