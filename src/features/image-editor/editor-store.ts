import { useMemo } from 'react';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { editedSize, validateFrameEdit } from '@/core/image/frame-edit';
import type { Frame } from '@/core/models/frame';
import { useWorkspace } from '@/features/workspace/workspace-context';
import type { WorkspaceSessionStore } from '@/features/workspace/session-store';
import {
  draftEdit,
  editorReducer,
  frameKeyOf,
  initialEditorState,
  isIdentityEdit,
  type EditorAction,
  type EditorState,
} from './edit-draft';

// One editor store per mounted workspace session, shared by the mode's slots.
const stores = new WeakMap<WorkspaceSessionStore, StoreApi<EditorState>>();

function useEditorStore(): StoreApi<EditorState> {
  const { session } = useWorkspace();
  let store = stores.get(session);
  if (!store) {
    store = createStore<EditorState>(initialEditorState);
    stores.set(session, store);
  }
  return store;
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorStore(), selector);
}

export function useEditorDispatch(): (action: EditorAction) => void {
  const store = useEditorStore();
  return useMemo(
    () => (action: EditorAction) =>
      store.setState((state) => editorReducer(state, action), true),
    [store],
  );
}

/** The draft edit checked against the frame it would be appended to. */
export function useDraft(frame: Frame) {
  const state = useEditor((current) => current);
  const size = editedSize(frame.sourceRect, frame.edits);
  const edit = draftEdit(state);
  return {
    state,
    size,
    /** False until the draft is seeded for this frame's current edits. */
    ready: state.frameKey === frameKeyOf(frame),
    edit,
    issues: validateFrameEdit(edit, size),
    identity: isIdentityEdit(edit, size),
  };
}
