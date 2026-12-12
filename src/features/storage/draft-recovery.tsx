import { useCallback, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import type { ProjectDraft } from '@/core/models/project';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { projectRepository } from './storage';

/** Recovery changes only the saved project name, never source images or frames. */
export function DraftRecovery({ projectId }: { projectId: string }) {
  const query = useCallback(async () => {
    const [project, draft] = await Promise.all([
      projectRepository.getProject(projectId),
      projectRepository.getDraft(projectId),
    ]);
    return { project, draft };
  }, [projectId]);
  const { state, retry } = useProjectQuery(query);
  const [review, setReview] = useState<ProjectDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const draft = state.status === 'ready' ? state.data.draft : undefined;
  const canRestore =
    state.status === 'ready' &&
    state.data.project?.revision === review?.baseRevision;
  const resolve = async (restore: boolean) => {
    if (!review || busy) return;
    setBusy(true);
    setError('');
    try {
      if (restore)
        await projectRepository.commitDraft(
          projectId,
          review.sessionId,
          review,
        );
      else
        await projectRepository.discardDraft(
          projectId,
          review.sessionId,
          review,
        );
      setReview(null);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Recovery failed. The draft was kept.',
      );
    } finally {
      setBusy(false);
    }
  };
  if (state.status === 'error')
    return (
      <Button size="sm" variant="outline" onClick={retry}>
        Retry recovery check
      </Button>
    );
  if (!draft && !review) return null;
  return (
    <>
      <Button
        ref={trigger}
        size="sm"
        variant="outline"
        onClick={() => {
          if (draft) {
            setReview(draft);
            setError('');
          }
        }}
      >
        Review recovery draft
      </Button>
      <Dialog.Root
        open={review !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setReview(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="project-dialog-overlay" />
          <Dialog.Content
            className="project-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (trigger.current?.isConnected) trigger.current.focus();
              else
                (
                  document.getElementById('workspace-main') ??
                  document.getElementById('main-content')
                )?.focus();
            }}
          >
            <Dialog.Title className="text-lg font-semibold">
              Recover project name
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">
              A previous editor left an unsaved project name. Restore it to the
              saved project, or discard it to keep the current name. Images,
              frames and animations are unchanged. Saving this draft invalidates
              the previous editor's pending name.
            </Dialog.Description>
            <label className="mt-5 block text-sm">
              Recovery draft name
              <Input className="mt-2" value={review?.name ?? ''} readOnly />
            </label>
            {!canRestore && (
              <p className="mt-3 text-sm" role="status">
                The saved project changed since this draft was created. Copy the
                draft name for manual recovery before discarding it.
              </p>
            )}
            {error && (
              <p className="mt-3 text-sm" role="alert">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setReview(null)}
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void resolve(false)}
              >
                Discard reviewed draft
              </Button>
              <Button
                disabled={busy || !canRestore}
                onClick={() => void resolve(true)}
              >
                Restore draft name
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
