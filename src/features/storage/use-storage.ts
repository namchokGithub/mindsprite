import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  estimateBrowserStorage,
  isStoragePersistent,
  type BrowserEstimate,
} from '../../infrastructure/browser/storage-manager';
import type { StorageUsage } from '../../infrastructure/repositories/project-repository';
import { projectRepository } from './storage';

type StorageState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      usage: StorageUsage;
      estimate: BrowserEstimate | null;
      persistent: boolean | null;
    };

export function useStorage() {
  const [state, setState] = useState<StorageState>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let generation = 0;
    // Only IndexedDB operations belong inside liveQuery. Browser APIs run after
    // each emitted snapshot and cannot break Dexie's dependency tracking.
    const subscription = liveQuery(() =>
      projectRepository.getUsage(),
    ).subscribe({
      next: (usage) => {
        const current = ++generation;
        void Promise.all([
          estimateBrowserStorage(),
          isStoragePersistent(),
        ]).then(([estimate, persistent]) => {
          if (active && generation === current)
            setState({ status: 'ready', usage, estimate, persistent });
        });
      },
      error: () => {
        generation++;
        if (active)
          setState({
            status: 'error',
            message:
              'Local project storage is unavailable. Allow site storage in your browser, then retry.',
          });
      },
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [revision]);
  return { state, refresh: () => setRevision((value) => value + 1) };
}

export function formatStorageBytes(bytes: number): string {
  if (bytes === 0) return '0 MB';
  if (bytes < 1_000_000) return '< 1 MB';
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
