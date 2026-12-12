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
import { StorageDatabase } from '../database/storage-database';
import {
  copyProjectAnimations,
  deleteProjectAnimations,
} from './animation-repository';
import {
  copyProjectFrames,
  deleteAssetFrames,
  deleteProjectFrames,
} from './frame-repository';
import {
  budgetedWriter,
  metadataBytes,
  touchProject,
  type BudgetedWrite,
  type RepositoryOptions,
} from './storage-ledger';

export class SaveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveConflictError';
  }
}

/** A reviewed recovery snapshot must not erase a newer edit from another tab. */
function assertDraftUnchanged(
  actual: ProjectDraft | undefined,
  expected?: ProjectDraft,
): void {
  if (
    expected &&
    (!actual ||
      actual.projectId !== expected.projectId ||
      actual.sessionId !== expected.sessionId ||
      actual.baseRevision !== expected.baseRevision ||
      actual.name !== expected.name ||
      actual.updatedAt !== expected.updatedAt)
  )
    throw new SaveConflictError(
      'The recovery draft changed. Close this dialog and review the latest draft.',
    );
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

export class ProjectRepository {
  private readonly write: BudgetedWrite;
  readonly limitBytes: number;

  constructor(
    private readonly db: StorageDatabase,
    options: RepositoryOptions = {},
  ) {
    const ledger = budgetedWriter(db, options);
    this.write = ledger.write;
    this.limitBytes = ledger.limitBytes;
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
      const assetIds = new Map<string, string>();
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
        assetIds.set(source.id, asset.id);
        delta += asset.bytes;
      }
      const frameIds = new Map<string, string>();
      delta += await copyProjectFrames(
        this.db,
        sourceId,
        copy.id,
        assetIds,
        frameIds,
      );
      delta += await copyProjectAnimations(
        this.db,
        sourceId,
        copy.id,
        frameIds,
      );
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
        delta:
          row.bytes - previousBytes + (await touchProject(this.db, projectId)),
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
        delta: row.bytes + (await touchProject(this.db, projectId)),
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
        delta:
          -source.bytes +
          (await deleteAssetFrames(this.db, projectId, id)) +
          (await touchProject(this.db, projectId)),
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
        delta: row.bytes + (await touchProject(this.db, input.projectId)),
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
    expectedDraft?: ProjectDraft,
  ): Promise<Stored<Project>> {
    return this.write(async () => {
      const project = await this.db.projects.get(projectId);
      const draft = await this.db.drafts.get(projectId);
      assertDraftUnchanged(draft, expectedDraft);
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

  async discardDraft(
    projectId: string,
    sessionId: string,
    expectedDraft?: ProjectDraft,
  ): Promise<void> {
    await this.write(async () => {
      const draft = await this.db.drafts.get(projectId);
      assertDraftUnchanged(draft, expectedDraft);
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
        delta:
          (await deleteProjectFrames(this.db, projectId)) +
          (await deleteProjectAnimations(this.db, projectId)) -
          ((project?.bytes ?? 0) +
            (draft?.bytes ?? 0) +
            (workspace?.bytes ?? 0) +
            assetBytes),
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
      await this.db.frames.clear();
      await this.db.collections.clear();
      await this.db.animations.clear();
      return { result: undefined, delta: -bytes };
    });
  }
}
