import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { toast } from 'sonner';
import type { AssetMetadata } from '@/core/models/project';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { frameRepository, projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { OriginalAssetImage } from './asset-image';

export interface AssetAction {
  type: 'preview' | 'rename' | 'duplicate' | 'delete';
  asset: AssetMetadata;
}

function AssetPreview({ id }: { id: string }) {
  const query = useCallback(() => projectRepository.getSourceAsset(id), [id]);
  const { state, retry } = useProjectQuery(query);
  if (state.status === 'loading') return <p role="status">Loading original…</p>;
  if (state.status === 'error')
    return (
      <div role="alert">
        <p>Could not read this image.</p>
        <Button variant="outline" onClick={retry}>
          Retry preview
        </Button>
      </div>
    );
  if (!state.data)
    return <p role="status">This image is no longer available.</p>;
  return <OriginalAssetImage blob={state.data.blob} name={state.data.name} />;
}

function FrameCascadeNotice({ id }: { id: string }) {
  const query = useCallback(
    () => frameRepository.countFramesForAsset(id),
    [id],
  );
  const { state } = useProjectQuery(query);
  if (state.status !== 'ready' || state.data === 0) return null;
  return ` ${state.data} ${state.data === 1 ? 'frame' : 'frames'} made from it will also be deleted.`;
}

export function AssetDialog({
  action: { type, asset },
  onClose,
  onComplete,
  returnFocus,
}: {
  action: AssetAction;
  onClose: () => void;
  onComplete: (message: string) => void;
  returnFocus: () => void;
}) {
  const [name, setName] = useState(() =>
    type === 'duplicate'
      ? `${asset.name.slice(0, 195).replace(/[\uD800-\uDBFF]$/, '')} copy`
      : asset.name,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const title = {
    preview: asset.name,
    rename: 'Rename image',
    duplicate: 'Duplicate image',
    delete: 'Delete image',
  }[type];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || type === 'preview') return;
    if (type === 'rename' && name.trim() === asset.name.trim()) return;
    if (type !== 'delete' && !name.trim()) {
      setError('Enter an image name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (type === 'rename')
        await projectRepository.renameSourceAsset(
          asset.projectId,
          asset.id,
          name,
          asset.name,
        );
      else if (type === 'duplicate')
        await projectRepository.duplicateSourceAsset(
          asset.projectId,
          asset.id,
          name,
        );
      else
        await projectRepository.deleteSourceAsset(
          asset.projectId,
          asset.id,
          asset.name,
        );
      const message = {
        rename: 'Image renamed.',
        duplicate: 'Image duplicated.',
        delete: 'Image deleted.',
      }[type];
      toast.success(message);
      onComplete(message);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Could not update the image. Try again.',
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
          className={
            type === 'preview'
              ? 'project-dialog asset-preview-dialog'
              : 'project-dialog'
          }
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (type === 'delete' || type === 'preview')
              cancel.current?.focus();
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
          <Dialog.Title className="text-lg font-semibold break-words">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 break-words text-muted-foreground">
            {type === 'delete' ? (
              <>
                {`Permanently delete “${asset.name}” from this project? This cannot be undone. Other copies are kept.`}
                <FrameCascadeNotice id={asset.id} />
              </>
            ) : type === 'rename' ? (
              'Change the image name. The original pixels stay unchanged.'
            ) : type === 'duplicate' ? (
              'Create an independent copy of the original image in this project.'
            ) : (
              `${asset.width} × ${asset.height} px · ${asset.type} · ${asset.size.toLocaleString()} bytes · Imported ${new Date(asset.createdAt).toLocaleString()}`
            )}
          </Dialog.Description>
          {type === 'preview' ? (
            <>
              <div className="mt-5">
                <AssetPreview id={asset.id} />
              </div>
              <div className="mt-5 flex justify-end">
                <Button ref={cancel} variant="outline" onClick={onClose}>
                  Close preview
                </Button>
              </div>
            </>
          ) : (
            <form
              className="mt-5"
              aria-busy={busy}
              onSubmit={(event) => {
                void submit(event);
              }}
            >
              {type !== 'delete' && (
                <>
                  <label htmlFor={inputId} className="mb-2 block text-sm">
                    Image name
                  </label>
                  <Input
                    id={inputId}
                    ref={input}
                    value={name}
                    maxLength={200}
                    autoComplete="off"
                    disabled={busy}
                    onChange={(event) => setName(event.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${inputId}-error` : undefined}
                  />
                </>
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
                  variant="outline"
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    busy ||
                    (type === 'rename' && name.trim() === asset.name.trim())
                  }
                >
                  {busy
                    ? 'Saving…'
                    : {
                        rename: 'Save name',
                        duplicate: 'Duplicate image',
                        delete: 'Delete image',
                      }[type]}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
