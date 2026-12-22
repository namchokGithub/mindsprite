import { useId, useRef, useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { toast } from 'sonner';
import type { Project } from '@/core/models/project';
import { projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import type { ProjectMenuAction } from './project-menu';

export type ProjectAction =
  { type: 'create' } | { type: ProjectMenuAction; project: Project };

export function ProjectDialog({
  action,
  onClose,
  onComplete,
  returnFocus,
}: {
  action: ProjectAction;
  onClose: () => void;
  onComplete: (project?: Project) => void;
  returnFocus: () => void;
}) {
  const [name, setName] = useState(() =>
    action.type === 'create'
      ? ''
      : action.type === 'duplicate'
        ? `${action.project.name.slice(0, 195).replace(/[\uD800-\uDBFF]$/, '')} copy`
        : action.project.name,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const title = {
    create: 'New project',
    rename: 'Rename project',
    duplicate: 'Duplicate project',
    delete: 'Delete project',
  }[action.type];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (action.type === 'rename' && name.trim() === action.project.name.trim())
      return;
    if (action.type !== 'delete' && !name.trim()) {
      setError('Enter a project name.');
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      switch (action.type) {
        case 'create':
          onComplete(await projectRepository.createProject(name));
          toast.success('Project created.');
          break;
        case 'rename':
          onComplete(
            await projectRepository.renameProject(
              action.project.id,
              name,
              action.project.revision,
            ),
          );
          toast.success('Project renamed.');
          break;
        case 'duplicate':
          onComplete(
            await projectRepository.duplicateProject(action.project.id, name),
          );
          toast.success('Project duplicated.');
          break;
        case 'delete':
          await projectRepository.clearProjectData(
            action.project.id,
            action.project.revision,
          );
          toast.success('Project deleted.');
          onComplete();
          break;
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not update the project. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="project-dialog-overlay" />
        <Dialog.Content
          className="project-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (action.type === 'delete') cancel.current?.focus();
            else {
              input.current?.focus();
              input.current?.select();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus();
          }}
        >
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 break-words text-muted-foreground">
            {action.type === 'delete'
              ? `Permanently delete “${action.project.name}”, its source images, and recovery draft? This cannot be undone.`
              : action.type === 'duplicate'
                ? 'Copy the saved project and its source images. Unsaved recovery drafts stay with the original.'
                : action.type === 'create'
                  ? 'Give your next sprite project a name. It will be saved in this browser.'
                  : 'Choose a new name for this project.'}
          </Dialog.Description>
          <form
            className="mt-5"
            onSubmit={(event) => {
              void submit(event);
            }}
            aria-busy={busy}
          >
            {action.type !== 'delete' && (
              <div>
                <label className="mb-2 block text-sm" htmlFor={inputId}>
                  Project name
                </label>
                <Input
                  ref={input}
                  id={inputId}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={200}
                  autoComplete="off"
                  disabled={busy}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${inputId}-error` : undefined}
                />
              </div>
            )}
            {error && (
              <p
                id={`${inputId}-error`}
                role="alert"
                className="mt-3 text-sm leading-6"
              >
                {error}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button
                ref={cancel}
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  busy ||
                  (action.type === 'rename' &&
                    name.trim() === action.project.name.trim())
                }
                className={
                  action.type === 'delete'
                    ? 'bg-foreground text-background hover:bg-foreground/80'
                    : undefined
                }
              >
                {busy
                  ? 'Saving…'
                  : {
                      create: 'Create project',
                      rename: 'Save name',
                      duplicate: 'Duplicate project',
                      delete: 'Delete project',
                    }[action.type]}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
