import Dexie from 'dexie';
import type { Stored, Project, SourceAsset } from '../../core/models/project';
import type { Frame } from '../../core/models/frame';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '../../core/models/animation';
import {
  archiveManifest,
  checkArchiveAbort,
  MAX_ARCHIVE_BYTES,
  MAX_MANIFEST_BYTES,
  parseManifest,
  type ArchiveOptions,
  type ProjectSnapshot,
} from '../../core/archive/project-archive';
import type { WorkspaceRecord } from '../../core/workspace/layout';
import type { StorageDatabase } from '../database/storage-database';
import {
  budgetedWriter,
  metadataBytes,
  type RepositoryOptions,
} from './storage-ledger';

export function snapshotProject(
  db: StorageDatabase,
  projectId: string,
): Promise<ProjectSnapshot> {
  return db.transaction(
    'r',
    [
      db.projects,
      db.assets,
      db.frames,
      db.collections,
      db.animations,
      db.workspaces,
    ],
    async () => {
      const project = await db.projects.get(projectId);
      if (!project) throw new Error('Project not found.');
      const [assets, frames, collections, animations, workspace] =
        await Promise.all([
          db.assets.where('projectId').equals(projectId).toArray(),
          db.frames.where('projectId').equals(projectId).sortBy('order'),
          db.collections.where('projectId').equals(projectId).toArray(),
          db.animations.where('projectId').equals(projectId).toArray(),
          db.workspaces.get(projectId),
        ]);
      const { bytes: projectBytes, ...projectData } = project;
      void projectBytes;
      return {
        project: projectData,
        assets: assets.map(({ bytes, ...value }) => {
          void bytes;
          return value;
        }),
        frames: frames.map(({ bytes, ...value }) => {
          void bytes;
          return value;
        }),
        collections: collections.map(({ bytes, ...value }) => {
          void bytes;
          return value;
        }),
        animations: animations.map(({ bytes, ...value }) => {
          void bytes;
          return value;
        }),
        workspace: workspace
          ? {
              projectId,
              explorerWidth: workspace.explorerWidth,
              inspectorWidth: workspace.inspectorWidth,
              explorerCollapsed: workspace.explorerCollapsed,
              inspectorCollapsed: workspace.inspectorCollapsed,
            }
          : null,
      };
    },
  );
}
function stored<
  T extends
    Project | Frame | SpriteCollection | SpriteAnimation | WorkspaceRecord,
>(value: T): Stored<T> {
  return { ...value, bytes: metadataBytes(value) };
}
function storedAsset(value: SourceAsset): Stored<SourceAsset> {
  const { blob, ...metadata } = value;
  return {
    ...value,
    bytes: blob.size + metadataBytes({ ...metadata, type: blob.type }),
  };
}
/** Imports a fresh project only. Any validation/quota/write failure is atomic. */
export async function restoreProject(
  db: StorageDatabase,
  snapshot: ProjectSnapshot,
  options: ArchiveOptions & RepositoryOptions = {},
): Promise<Project> {
  checkArchiveAbort(options.signal);
  const manifest = archiveManifest(snapshot);
  const manifestBytes = new TextEncoder().encode(
    JSON.stringify(manifest),
  ).byteLength;
  if (manifestBytes > MAX_MANIFEST_BYTES)
    throw new Error('Project manifest exceeds the 8 MB safety limit.');
  const files = new Map<string, Uint8Array>([
    ['manifest.json', new Uint8Array()],
  ]);
  let total = manifestBytes;
  for (const [i, asset] of snapshot.assets.entries()) {
    checkArchiveAbort(options.signal);
    total += asset.blob.size;
    if (total > MAX_ARCHIVE_BYTES)
      throw new Error('Project archive exceeds the 256 MB safety limit.');
    files.set(
      `assets/source-${i}.bin`,
      new Uint8Array(await asset.blob.arrayBuffer()),
    );
  }
  // Revalidate at the repository boundary, before opening a write transaction.
  const valid = await parseManifest(manifest, files, options);
  checkArchiveAbort(options.signal);
  options.onProgress?.(0.2);
  const id = crypto.randomUUID();
  const now = Date.now();
  const project: Project = {
    id,
    name: `${valid.project.name.slice(0, 189)} (restored)`,
    createdAt: now,
    updatedAt: now,
    revision: 0,
  };
  const assetIds = new Map(
    valid.assets.map((asset) => [asset.id, crypto.randomUUID()]),
  );
  const frameIds = new Map(
    valid.frames.map((frame) => [frame.id, crypto.randomUUID()]),
  );
  const collectionIds = new Map(
    valid.collections.map((collection) => [collection.id, crypto.randomUUID()]),
  );
  const mapped = (map: ReadonlyMap<string, string>, original: string) => {
    const result = map.get(original);
    if (!result) throw new Error('Archive references a missing record.');
    return result;
  };
  const projectRow = stored(project);
  const assets = valid.assets.map((asset) =>
    storedAsset({ ...asset, id: mapped(assetIds, asset.id), projectId: id }),
  );
  const frames = valid.frames.map((frame) =>
    stored({
      ...frame,
      id: mapped(frameIds, frame.id),
      projectId: id,
      sourceAssetId: mapped(assetIds, frame.sourceAssetId),
    }),
  );
  const collections = valid.collections.map((collection) =>
    stored({
      ...collection,
      id: mapped(collectionIds, collection.id),
      projectId: id,
      frameIds: collection.frameIds.map((value) => mapped(frameIds, value)),
      revision: 1,
    }),
  );
  const animations = valid.animations.map((animation) =>
    stored({
      ...animation,
      id: crypto.randomUUID(),
      projectId: id,
      collectionId: mapped(collectionIds, animation.collectionId),
      frameIds: animation.frameIds.map((value) => mapped(frameIds, value)),
      revision: 1,
    }),
  );
  const workspace = valid.workspace
    ? stored({ ...valid.workspace, projectId: id })
    : null;
  const delta =
    projectRow.bytes +
    [...assets, ...frames, ...collections, ...animations].reduce(
      (sum, row) => sum + row.bytes,
      0,
    ) +
    (workspace?.bytes ?? 0);
  let abortWrite: (() => void) | undefined;
  let result: Project;
  try {
    result = await budgetedWriter(db, options).write(async () => {
      checkArchiveAbort(options.signal);
      const transaction = Dexie.currentTransaction;
      if (!transaction) throw new Error('Restore transaction is unavailable.');
      abortWrite = () => {
        if (transaction.active) transaction.abort();
      };
      options.signal?.addEventListener('abort', abortWrite, { once: true });
      await db.projects.add(projectRow);
      await db.assets.bulkAdd(assets);
      await db.frames.bulkAdd(frames);
      await db.collections.bulkAdd(collections);
      await db.animations.bulkAdd(animations);
      if (workspace) await db.workspaces.add(workspace);
      checkArchiveAbort(options.signal);
      return { result: project, delta };
    });
  } catch (error) {
    // Aborting an active request can surface as InvalidStateError in IndexedDB.
    checkArchiveAbort(options.signal);
    throw error;
  } finally {
    if (abortWrite) options.signal?.removeEventListener('abort', abortWrite);
  }
  options.onProgress?.(1);
  return result;
}
