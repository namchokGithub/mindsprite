import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { AssetMetadata, Project } from '@/core/models/project';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { frameRepository, projectRepository } from '@/features/storage/storage';
import { createFrameEditing } from './frame-commands';
import { createWorkspaceSession } from './session-store';
import {
  WorkspaceContext,
  type FramesQuery,
  type WorkspaceContextValue,
} from './workspace-context';
import { createWorkspacePixels } from './workspace-pixels';

/** Owns one project's session store, frame history and pixel worker. */
export function WorkspaceProvider({
  project,
  assets,
  children,
}: {
  project: Project;
  assets: AssetMetadata[];
  children: ReactNode;
}) {
  const projectId = project.id;
  const [session] = useState(createWorkspaceSession);
  const [{ history, commands }] = useState(() =>
    createFrameEditing(projectId, frameRepository),
  );
  const [pixels] = useState(() =>
    createWorkspacePixels(
      async (id) => (await projectRepository.getSourceAsset(id))?.blob,
    ),
  );
  useEffect(() => () => pixels.dispose(), [pixels]);
  const query = useCallback(
    () => frameRepository.listFrames(projectId),
    [projectId],
  );
  const { state, retry } = useProjectQuery(query);
  const framesQuery: FramesQuery =
    state.status === 'ready'
      ? { status: 'ready', frames: state.data }
      : { status: state.status };
  const value: WorkspaceContextValue = {
    project,
    assets,
    session,
    framesQuery,
    retryFrames: retry,
    commands,
    history,
    pixels,
  };
  useEffect(() => {
    if (
      !import.meta.env.DEV &&
      import.meta.env.VITE_WORKSPACE_TEST_HOOKS !== 'true'
    )
      return;
    const target = window as { __mindspriteWorkspace?: unknown };
    target.__mindspriteWorkspace = { commands, history, session };
    return () => {
      delete target.__mindspriteWorkspace;
    };
  }, [commands, history, session]);
  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}
