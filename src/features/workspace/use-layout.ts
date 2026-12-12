import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  validateWorkspaceLayout,
  type WorkspaceLayout,
} from '../../core/workspace/layout';
import { projectRepository } from '../storage/storage';

export function useWorkspaceLayout(
  projectId: string,
  initial?: WorkspaceLayout,
) {
  const [layout, setLayout] = useState<WorkspaceLayout>(() => {
    try {
      if (initial) {
        validateWorkspaceLayout(initial);
        return initial;
      }
    } catch {
      /* A damaged preference must not prevent opening the project. */
    }
    return { ...DEFAULT_WORKSPACE_LAYOUT };
  });
  const latest = useRef(layout);
  const dirty = useRef(false);
  const active = useRef(true);
  const tail = useRef<Promise<void>>(Promise.resolve());
  const [status, setStatus] = useState('Layout saved');
  const save = useCallback(
    (value: WorkspaceLayout) => {
      const operation = tail.current
        .catch(() => undefined)
        .then(() => projectRepository.saveWorkspaceLayout(projectId, value));
      tail.current = operation;
      void operation.then(
        () => {
          if (active.current && latest.current === value) {
            dirty.current = false;
            setStatus('Layout saved');
          }
        },
        (error) => {
          if (active.current && latest.current === value)
            setStatus(
              `Layout not saved: ${error instanceof Error ? error.message : 'Check browser storage and retry.'}`,
            );
        },
      );
    },
    [projectId],
  );
  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(() => save(layout), 300);
    return () => clearTimeout(timer);
  }, [layout, save]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (dirty.current) save(latest.current);
    };
  }, [save]);
  const update = (patch: Partial<WorkspaceLayout>) => {
    const next = { ...latest.current, ...patch };
    validateWorkspaceLayout(next);
    if (
      next.explorerWidth === latest.current.explorerWidth &&
      next.inspectorWidth === latest.current.inspectorWidth &&
      next.explorerCollapsed === latest.current.explorerCollapsed &&
      next.inspectorCollapsed === latest.current.inspectorCollapsed
    )
      return;
    latest.current = next;
    dirty.current = true;
    setLayout(next);
    setStatus('Saving layout…');
  };
  return {
    layout,
    update,
    status,
    retry: () => save(latest.current),
    reset: () => update(DEFAULT_WORKSPACE_LAYOUT),
  };
}
