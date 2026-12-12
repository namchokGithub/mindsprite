import type { Project } from '../../core/models/project';
import {
  estimateBrowserStorage,
  type BrowserEstimate,
} from '../browser/storage-manager';
import type { StorageDatabase } from '../database/storage-database';

// MB is decimal. The budget accounts for persisted payloads, not browser overhead.
export const APP_STORAGE_LIMIT = 888_000_000;

export class StorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageError';
  }
}

export function metadataBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

export interface RepositoryOptions {
  estimate?: () => Promise<BrowserEstimate | null>;
  limitBytes?: number;
}

export type BudgetedWrite = <T>(
  operation: () => Promise<{ result: T; delta: number }>,
) => Promise<T>;

/**
 * Runs each operation in one read/write transaction with the usage ledger.
 * Browser estimates run before the transaction so it cannot auto-commit early.
 */
export function budgetedWriter(
  db: StorageDatabase,
  options: RepositoryOptions = {},
): { limitBytes: number; write: BudgetedWrite } {
  const estimateStorage = options.estimate ?? estimateBrowserStorage;
  const limitBytes = options.limitBytes ?? APP_STORAGE_LIMIT;
  const write: BudgetedWrite = async (operation) => {
    const baseline = (await db.usage.get('total'))?.bytes ?? 0;
    const estimate = await estimateStorage();
    try {
      return await db.transaction(
        'rw',
        [
          db.projects,
          db.assets,
          db.drafts,
          db.usage,
          db.workspaces,
          db.frames,
          db.collections,
          db.animations,
        ],
        async () => {
          const current = (await db.usage.get('total'))?.bytes ?? 0;
          const { result, delta } = await operation();
          const next = current + delta;
          if (!Number.isSafeInteger(next) || next < 0)
            throw new StorageError(
              'Storage accounting is invalid. Reload before saving.',
            );
          if (delta > 0 && next > limitBytes)
            throw new StorageError(
              'The 888 MB application storage limit has been reached. Clear project data to free space.',
            );
          // Include concurrent app growth since the estimate; actual IDB quota errors
          // remain authoritative because the browser estimate is approximate.
          if (
            delta > 0 &&
            estimate &&
            Math.max(0, current - baseline) + delta >
              Math.max(0, estimate.quota - estimate.usage)
          ) {
            throw new StorageError(
              'Browser storage is full. Free disk space or clear project data before saving.',
            );
          }
          await db.usage.put({ id: 'total', bytes: next });
          return result;
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        throw new StorageError(
          'Browser storage is full. Your previous saved data is unchanged.',
          { cause: error },
        );
      }
      throw error;
    }
  };
  return { limitBytes, write };
}

/** Call inside a budgeted write. Returns the project row's byte delta. */
export async function touchProject(
  db: StorageDatabase,
  projectId: string,
): Promise<number> {
  const project = await db.projects.get(projectId);
  if (!project) throw new Error('Project not found.');
  // Content edits affect recency, but not the independent name-draft revision.
  const data: Project = {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: Date.now(),
    revision: project.revision,
  };
  const row = { ...data, bytes: metadataBytes(data) };
  await db.projects.put(row);
  return row.bytes - project.bytes;
}
