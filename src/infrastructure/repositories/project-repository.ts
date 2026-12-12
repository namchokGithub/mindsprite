import {
  validateWorkspaceLayout,
  type WorkspaceLayout,
  type WorkspaceRecord,
} from '../../core/workspace/layout';
import type {
  AssetMetadata,
  Project,
  ProjectDraft,
  SourceAsset,
  Stored,
} from '../../core/models/project';
import {
  estimateBrowserStorage,
  type BrowserEstimate,
} from '../browser/storage-manager';
import { StorageDatabase } from '../database/storage-database';

// MB is decimal. The budget accounts for persisted payloads, not browser overhead.
export const APP_STORAGE_LIMIT = 888_000_000;

export class StorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageError';
  }
}

export class SaveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveConflictError';
  }
}

function metadataBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function storeSourceAsset(data: SourceAsset): Stored<SourceAsset> {
  const { blob, ...metadata } = data;
  return {
    ...data,
    bytes: blob.size + metadataBytes({ ...metadata, type: blob.type }),
  };
}

function validateName(name: string): void {
  if (!name.trim() || name.length > 200)
    throw new Error('Name must contain 1–200 characters.');
}

export interface StorageUsage {
  bytes: number;
  limitBytes: number;
  projectCount: number;
}

interface RepositoryOptions {
  estimate?: () => Promise<BrowserEstimate | null>;
  limitBytes?: number;
}

export class ProjectRepository {
  private readonly estimate: () => Promise<BrowserEstimate | null>;
  readonly limitBytes: number;

  constructor(
    private readonly db: StorageDatabase,
    options: RepositoryOptions = {},
  ) {
    this.estimate = options.estimate ?? estimateBrowserStorage;
    this.limitBytes = options.limitBytes ?? APP_STORAGE_LIMIT;
  }

  /** Browser estimates run before the transaction so it cannot auto-commit early. */
  private async write<T>(
    operation: () => Promise<{ result: T; delta: number }>,
  ): Promise<T> {
    const baseline = (await this.db.usage.get('total'))?.bytes ?? 0;
    const estimate = await this.estimate();
    try {
      return await this.db.transaction(
        'rw',
        [
          this.db.projects,
          this.db.assets,
          this.db.drafts,
          this.db.usage,
          this.db.workspaces,
        ],
        async () => {
          const current = (await this.db.usage.get('total'))?.bytes ?? 0;
          const { result, delta } = await operation();
          const next = current + delta;
          if (!Number.isSafeInteger(next) || next < 0)
            throw new StorageError(
              'Storage accounting is invalid. Reload before saving.',
            );
          if (delta > 0 && next > this.limitBytes)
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
          await this.db.usage.put({ id: 'total', bytes: next });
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
  }

  getWorkspaceLayout(
    projectId: string,
  ): Promise<Stored<WorkspaceRecord> | undefined> {
    return this.db.workspaces.get(projectId);
  }

  async saveWorkspaceLayout(
    projectId: string,
    layout: WorkspaceLayout,
  ): Promise<void> {
    validateWorkspaceLayout(layout);
    await this.write(async () => {
      if (!(await this.db.projects.get(projectId)))
        throw new Error('Project not found.');
      const previous = await this.db.workspaces.get(projectId);
      const data: WorkspaceRecord = {
        projectId,
        explorerWidth: layout.explorerWidth,
        inspectorWidth: layout.inspectorWidth,
        explorerCollapsed: layout.explorerCollapsed,
        inspectorCollapsed: layout.inspectorCollapsed,
      };
      const row = { ...data, bytes: metadataBytes(data) };
      await this.db.workspaces.put(row);
      return { result: undefined, delta: row.bytes - (previous?.bytes ?? 0) };
    });
  }

  getProject(id: string): Promise<Stored<Project> | undefined> {
    return this.db.projects.get(id);
  }
  getSourceAsset(id: string): Promise<Stored<SourceAsset> | undefined> {
    return this.db.assets.get(id);
  }
  getDraft(projectId: string): Promise<Stored<ProjectDraft> | undefined> {
    return this.db.drafts.get(projectId);
  }

  listProjects(): Promise<Stored<Project>[]> {
    return this.db.projects.orderBy('updatedAt').reverse().toArray();
  }

  async getProjectOverview(id: string) {
    return this.db.transaction(
      'r',
      [this.db.projects, this.db.assets, this.db.drafts],
      async () => {
        const project = await this.db.projects.get(id);
        if (!project) return undefined;
        return {
          project,
          sourceAssetCount: await this.db.assets
            .where('projectId')
            .equals(id)
            .count(),
          hasDraft: Boolean(await this.db.drafts.get(id)),
        };
      },
    );
  }

  async renameProject(
    id: string,
    name: string,
    expectedRevision: number,
  ): Promise<Stored<Project>> {
    validateName(name);
    return this.write(async () => {
      const project = await this.db.projects.get(id);
      if (!project) throw new Error('Project not found.');
      if (project.revision !== expectedRevision)
        throw new SaveConflictError(
          'The project changed. Close this dialog and try again with the latest version.',
        );
      if (await this.db.drafts.get(id))
        throw new SaveConflictError(
          'This project has a recovery draft. Its name is protected until that draft is recovered or discarded in the editor.',
        );
      const data: Project = {
        id,
        name: name.trim(),
        createdAt: project.createdAt,
        updatedAt: Date.now(),
        revision: project.revision + 1,
      };
      const row = { ...data, bytes: metadataBytes(data) };
      await this.db.projects.put(row);
      return { result: row, delta: row.bytes - project.bytes };
    });
  }

  async duplicateProject(
    sourceId: string,
    name: string,
  ): Promise<Stored<Project>> {
    validateName(name);
    return this.write(async () => {
      if (!(await this.db.projects.get(sourceId)))
        throw new Error('Project not found.');
      const now = Date.now();
      const data: Project = {
        id: crypto.randomUUID(),
        name: name.trim(),
        createdAt: now,
        updatedAt: now,
        revision: 0,
      };
      const copy = { ...data, bytes: metadataBytes(data) };
      await this.db.projects.add(copy);
      let delta = copy.bytes;
      // Keep only source keys in memory; reuse immutable Blob handles instead of
      // decoding or copying pixel buffers. The full logical payload is budgeted.
      const keys = await this.db.assets
        .where('projectId')
        .equals(sourceId)
        .primaryKeys();
      for (const key of keys) {
        const source = await this.db.assets.get(key);
        if (!source) throw new Error('A source asset is missing.');
        const asset = storeSourceAsset({
          id: crypto.randomUUID(),
          projectId: copy.id,
          name: source.name,
          blob: source.blob,
          width: source.width,
          height: source.height,
          createdAt: now,
        });
        await this.db.assets.add(asset);
        delta += asset.bytes;
      }
      const workspace = await this.db.workspaces.get(sourceId);
      if (workspace) {
        const data: WorkspaceRecord = {
          projectId: copy.id,
          explorerWidth: workspace.explorerWidth,
          inspectorWidth: workspace.inspectorWidth,
          explorerCollapsed: workspace.explorerCollapsed,
          inspectorCollapsed: workspace.inspectorCollapsed,
        };
        const row = { ...data, bytes: metadataBytes(data) };
        await this.db.workspaces.add(row);
        delta += row.bytes;
      }
      // Recovery drafts belong to the original session and are never duplicated.
      return { result: copy, delta };
    });
  }

  async getUsage(): Promise<StorageUsage> {
    return this.db.transaction(
      'r',
      [this.db.usage, this.db.projects],
      async () => ({
        bytes: (await this.db.usage.get('total'))?.bytes ?? 0,
        projectCount: await this.db.projects.count(),
        limitBytes: this.limitBytes,
      }),
    );
  }

  async createProject(name: string): Promise<Stored<Project>> {
    validateName(name);
    const now = Date.now();
    const data: Project = {
      id: crypto.randomUUID(),
      name: name.trim(),
      createdAt: now,
      updatedAt: now,
      revision: 0,
    };
    const row = { ...data, bytes: metadataBytes(data) };
    return this.write(async () => {
      await this.db.projects.add(row);
      return { result: row, delta: row.bytes };
    });
  }

  async listSourceAssets(projectId: string): Promise<AssetMetadata[]> {
    const assets: AssetMetadata[] = [];
    await this.db.assets
      .where('projectId')
      .equals(projectId)
      .each((asset) => {
        assets.push({
          id: asset.id,
          projectId: asset.projectId,
          name: asset.name,
          width: asset.width,
          height: asset.height,
          createdAt: asset.createdAt,
          type: asset.blob.type,
          size: asset.blob.size,
        });
      });
    return assets.sort(
      (a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id),
    );
  }

  private async touchProject(projectId: string): Promise<number> {
    const project = await this.db.projects.get(projectId);
    if (!project) throw new Error('Project not found.');
    // Asset edits affect recency, but not the independent name-draft revision.
    const data: Project = {
      id: project.id,
      name: project.name,
      createdAt: project.createdAt,
      updatedAt: Date.now(),
      revision: project.revision,
    };
    const row = { ...data, bytes: metadataBytes(data) };
    await this.db.projects.put(row);
    return row.bytes - project.bytes;
  }

  private async sourceInProject(
    projectId: string,
    id: string,
    expectedName?: string,
  ) {
    const asset = await this.db.assets.get(id);
    if (!asset || asset.projectId !== projectId)
      throw new Error('Asset not found in this project.');
    if (expectedName !== undefined && asset.name !== expectedName)
      throw new SaveConflictError(
        'The asset changed. Close this dialog and review its latest name.',
      );
    return asset;
  }

  async renameSourceAsset(
    projectId: string,
    id: string,
    name: string,
    expectedName: string,
  ): Promise<void> {
    validateName(name);
    await this.write(async () => {
      const source = await this.sourceInProject(projectId, id, expectedName);
      const { bytes: previousBytes, ...data } = source;
      const row = storeSourceAsset({ ...data, name: name.trim() });
      await this.db.assets.put(row);
      return {
        result: undefined,
        delta: row.bytes - previousBytes + (await this.touchProject(projectId)),
      };
    });
  }

  async duplicateSourceAsset(
    projectId: string,
    id: string,
    name: string,
  ): Promise<Stored<SourceAsset>> {
    validateName(name);
    return this.write(async () => {
      const source = await this.sourceInProject(projectId, id);
      const row = storeSourceAsset({
        id: crypto.randomUUID(),
        projectId,
        name: name.trim(),
        blob: source.blob,
        width: source.width,
        height: source.height,
        createdAt: Date.now(),
      });
      await this.db.assets.add(row);
      return {
        result: row,
        delta: row.bytes + (await this.touchProject(projectId)),
      };
    });
  }

  async deleteSourceAsset(
    projectId: string,
    id: string,
    expectedName: string,
  ): Promise<void> {
    await this.write(async () => {
      const source = await this.sourceInProject(projectId, id, expectedName);
      await this.db.assets.delete(id);
      return {
        result: undefined,
        delta: -source.bytes + (await this.touchProject(projectId)),
      };
    });
  }

  async addSourceAsset(input: Omit<SourceAsset, 'createdAt'>): Promise<void> {
    validateName(input.name);
    if (
      !input.id ||
      !(input.blob instanceof Blob) ||
      !Number.isSafeInteger(input.width) ||
      input.width < 1 ||
      !Number.isSafeInteger(input.height) ||
      input.height < 1
    )
      throw new Error('Invalid source asset.');
    const data = { ...input, createdAt: Date.now() };
    const row = storeSourceAsset(data);
    await this.write(async () => {
      if (!(await this.db.projects.get(input.projectId)))
        throw new Error('Project not found.');
      // add() deliberately rejects replacement of immutable source bytes.
      await this.db.assets.add(row);
      return {
        result: undefined,
        delta: row.bytes + (await this.touchProject(input.projectId)),
      };
    });
  }

  async stageDraft(draft: ProjectDraft): Promise<void> {
    validateName(draft.name);
    if (
      !draft.sessionId ||
      !Number.isSafeInteger(draft.baseRevision) ||
      draft.baseRevision < 0 ||
      !Number.isFinite(draft.updatedAt)
    )
      throw new Error('Invalid save session.');
    const row = { ...draft, bytes: metadataBytes(draft) };
    await this.write(async () => {
      const project = await this.db.projects.get(draft.projectId);
      if (!project) throw new Error('Project not found.');
      if (project.revision !== draft.baseRevision)
        throw new SaveConflictError(
          'The project changed. Reload or recover your draft before saving.',
        );
      const previous = await this.db.drafts.get(draft.projectId);
      if (previous && previous.sessionId !== draft.sessionId)
        throw new SaveConflictError(
          'Another edit session has an unsaved draft. Recover or discard it first.',
        );
      await this.db.drafts.put(row);
      return { result: undefined, delta: row.bytes - (previous?.bytes ?? 0) };
    });
  }

  async commitDraft(
    projectId: string,
    sessionId: string,
  ): Promise<Stored<Project>> {
    return this.write(async () => {
      const project = await this.db.projects.get(projectId);
      const draft = await this.db.drafts.get(projectId);
      if (!project || !draft)
        throw new Error('Project or recovery draft not found.');
      if (
        draft.sessionId !== sessionId ||
        draft.baseRevision !== project.revision
      )
        throw new SaveConflictError(
          'The project changed or another session owns this draft. Reload before saving.',
        );
      const data: Project = {
        id: project.id,
        name: draft.name.trim(),
        createdAt: project.createdAt,
        updatedAt: Date.now(),
        revision: project.revision + 1,
      };
      const row = { ...data, bytes: metadataBytes(data) };
      await this.db.projects.put(row);
      await this.db.drafts.delete(projectId);
      return { result: row, delta: row.bytes - project.bytes - draft.bytes };
    });
  }

  /** Explicit recovery transfers ownership, invalidating the interrupted writer. */
  async claimDraft(
    projectId: string,
    previousSessionId: string,
    sessionId: string,
  ): Promise<Stored<ProjectDraft>> {
    return this.write(async () => {
      const project = await this.db.projects.get(projectId);
      const draft = await this.db.drafts.get(projectId);
      if (
        !project ||
        !draft ||
        draft.sessionId !== previousSessionId ||
        draft.baseRevision !== project.revision
      )
        throw new SaveConflictError(
          'The project or draft changed. Keep it for manual recovery.',
        );
      const data: ProjectDraft = {
        projectId,
        sessionId,
        baseRevision: draft.baseRevision,
        name: draft.name,
        updatedAt: draft.updatedAt,
      };
      const row = { ...data, bytes: metadataBytes(data) };
      await this.db.drafts.put(row);
      return { result: row, delta: row.bytes - draft.bytes };
    });
  }

  async discardDraft(projectId: string, sessionId: string): Promise<void> {
    await this.write(async () => {
      const draft = await this.db.drafts.get(projectId);
      if (draft && draft.sessionId !== sessionId)
        throw new SaveConflictError('Another session owns this draft.');
      await this.db.drafts.delete(projectId);
      return { result: undefined, delta: -(draft?.bytes ?? 0) };
    });
  }

  async clearProjectData(
    projectId: string,
    expectedRevision?: number,
  ): Promise<void> {
    await this.write(async () => {
      const project = await this.db.projects.get(projectId);
      if (
        expectedRevision !== undefined &&
        (!project || project.revision !== expectedRevision)
      )
        throw new SaveConflictError(
          'The project changed. Review its latest version before deleting.',
        );
      const draft = await this.db.drafts.get(projectId);
      const workspace = await this.db.workspaces.get(projectId);
      let assetBytes = 0;
      await this.db.assets
        .where('projectId')
        .equals(projectId)
        .each((asset) => {
          assetBytes += asset.bytes;
        });
      await this.db.assets.where('projectId').equals(projectId).delete();
      await this.db.drafts.delete(projectId);
      await this.db.projects.delete(projectId);
      await this.db.workspaces.delete(projectId);
      return {
        result: undefined,
        delta: -(
          (project?.bytes ?? 0) +
          (draft?.bytes ?? 0) +
          (workspace?.bytes ?? 0) +
          assetBytes
        ),
      };
    });
  }

  async clearAllProjectData(): Promise<void> {
    await this.write(async () => {
      const bytes = (await this.db.usage.get('total'))?.bytes ?? 0;
      await this.db.projects.clear();
      await this.db.assets.clear();
      await this.db.drafts.clear();
      await this.db.workspaces.clear();
      return { result: undefined, delta: -bytes };
    });
  }
}
