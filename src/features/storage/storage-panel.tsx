import { ProjectStorage } from './project-storage';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/components/ui/alert-dialog';
import { Button } from '@/shared/components/ui/button';
import { Progress } from '@/shared/components/ui/progress';
import { requestStoragePersistence } from '@/infrastructure/browser/storage-manager';
import { projectRepository } from './storage';
import { formatStorageBytes, useStorage } from './use-storage';

export function StoragePanel() {
  const { state, refresh } = useStorage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const clearData = async () => {
    setBusy(true);
    setMessage('');
    try {
      await projectRepository.clearAllProjectData();
      setMessage('All local project data was cleared.');
      toast.success('All local project data was cleared.');
    } catch {
      const text =
        'Could not clear project data. The transaction was cancelled; retry after checking browser storage.';
      setMessage(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  };

  const requestPersistence = async () => {
    setBusy(true);
    const result = await requestStoragePersistence();
    const text =
      result === true
        ? 'Persistent storage is enabled.'
        : result === false
          ? 'Your browser did not grant persistent storage. It may remove local data when space is needed.'
          : 'Persistent storage requests are unavailable in this browser.';
    setMessage(text);
    if (result === true) toast.success(text);
    else toast.error(text);
    refresh();
    setBusy(false);
  };

  return (
    <div className="page-container">
      <div className="page-heading">
        <h1>Local storage</h1>
        <p>Manage the space used by your projects in this browser.</p>
      </div>
      {state.status === 'loading' && (
        <p role="status">Checking local storage…</p>
      )}
      {state.status === 'error' && (
        <div role="alert">
          <p className="mb-4 text-sm">{state.message}</p>
          <Button variant="outline" onClick={refresh}>
            Retry storage
          </Button>
        </div>
      )}
      {state.status === 'ready' && (
        <section className="settings-section" aria-labelledby="storage-heading">
          <h2 id="storage-heading">Project data</h2>
          <p className="mt-4 font-mono text-sm">
            {formatStorageBytes(state.usage.bytes)} of 888 MB ·{' '}
            {state.usage.projectCount}{' '}
            {state.usage.projectCount === 1 ? 'project' : 'projects'}
          </p>
          <Progress
            className="mt-3 h-2.5"
            aria-label="Application storage used"
            max={state.usage.limitBytes}
            value={state.usage.bytes}
          />
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            This limit covers project records, original image files, and
            recovery drafts across all projects. Browser database overhead is
            additional.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            {state.estimate
              ? `Browser space remaining for this origin: ${formatStorageBytes(Math.max(0, state.estimate.quota - state.estimate.usage))}. Other apps on the same origin can share this space.`
              : 'Browser quota information is unavailable. Saving still depends on the space your browser allows.'}
          </p>
          <div className="mt-8 border-t pt-6">
            <h2>Data retention</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {state.persistent === true
                ? 'Persistent storage is enabled. Clearing site data can still remove your projects.'
                : 'Local data may be removed by your browser. You can ask it to keep this site’s data; permission is not guaranteed.'}
            </p>
            {state.persistent !== true && (
              <Button
                className="mt-4"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  void requestPersistence();
                }}
              >
                Request persistent storage
              </Button>
            )}
          </div>
          <div className="mt-8 border-t pt-6">
            <h2>Clear project data</h2>
            <p className="mt-3 mb-4 text-sm leading-6 text-muted-foreground">
              Permanently remove all projects, source images, and recovery
              drafts from this browser. Your appearance preference is kept.
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={busy || state.usage.projectCount === 0}
                >
                  Clear all project data
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogTitle>Clear all project data?</AlertDialogTitle>
                <AlertDialogDescription>
                  Permanently delete all local projects, source images, and
                  recovery drafts? This cannot be undone. Your theme preference
                  will be kept.
                </AlertDialogDescription>
                <div className="mt-5 flex justify-end gap-2">
                  <AlertDialogCancel asChild>
                    <Button variant="ghost" size="sm">
                      Cancel
                    </Button>
                  </AlertDialogCancel>
                  <AlertDialogAction asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-destructive/60 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => {
                        void clearData();
                      }}
                    >
                      Delete all data
                    </Button>
                  </AlertDialogAction>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      )}
      <ProjectStorage />
      <p className="mt-5 text-sm" role="status">
        {message}
      </p>
    </div>
  );
}
