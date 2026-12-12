import Dexie from 'dexie';
import type { Frame, FramePlacement, Rect } from '../../core/models/frame';
import type { Stored } from '../../core/models/project';
import type { StorageDatabase } from '../database/storage-database';
import {
  budgetedWriter,
  metadataBytes,
  touchProject,
  type BudgetedWrite,
  type RepositoryOptions,
} from './storage-ledger';

export type FrameInput = Pick<Frame, 'sourceAssetId' | 'sourceRect'> &
  Partial<Pick<Frame, 'edits' | 'placement'>>;

export type FramePatch = Pick<Frame, 'id'> &
  Partial<Pick<Frame, 'sourceRect' | 'edits' | 'placement'>>;

function storeFrame(frame: Frame): Stored<Frame> {
  const { x, y, width, height } = frame.sourceRect;
  const data: Frame = {
    id: frame.id,
    projectId: frame.projectId,
    sourceAssetId: frame.sourceAssetId,
    order: frame.order,
    sourceRect: { x, y, width, height },
    edits: frame.edits,
    placement: frame.placement,
    createdAt: frame.createdAt,
  };
  return { ...data, bytes: metadataBytes(data) };
}

const isInteger = Number.isSafeInteger;

function validatePlacement(placement: FramePlacement | null): void {
  if (
    placement &&
    !(
      isInteger(placement.canvasWidth) &&
      placement.canvasWidth >= 1 &&
      isInteger(placement.canvasHeight) &&
      placement.canvasHeight >= 1 &&
      isInteger(placement.offsetX) &&
      isInteger(placement.offsetY)
    )
  )
    throw new Error('Invalid frame placement.');
}

/** Rejects frames that do not fit inside a source asset of this project. */
async function validateSource(
  db: StorageDatabase,
  projectId: string,
  sourceAssetId: string,
  rect: Rect,
): Promise<void> {
  const asset = await db.assets.get(sourceAssetId);
  if (!asset || asset.projectId !== projectId)
    throw new Error('Source asset not found in this project.');
  if (!(
    isInteger(rect.x) &&
    isInteger(rect.y) &&
    isInteger(rect.width) &&
    isInteger(rect.height) &&
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.width >= 1 &&
    rect.height >= 1 &&
    rect.x + rect.width <= asset.width &&
    rect.y + rect.height <= asset.height
  ))
    throw new Error('Frame rectangle must lie inside its source image.');
}

function orderedFrames(
  db: StorageDatabase,
  projectId: string,
): Promise<Stored<Frame>[]> {
  return db.frames
    .where('[projectId+order]')
    .between([projectId, Dexie.minKey], [projectId, Dexie.maxKey])
    .toArray();
}

/** Rewrites `order` to 0..n-1 in the current order. Returns the byte delta. */
async function writeOrder(
  db: StorageDatabase,
  frames: Stored<Frame>[],
): Promise<number> {
  let delta = 0;
  for (const [order, frame] of frames.entries()) {
    if (frame.order === order) continue;
    const row = storeFrame({ ...frame, order });
    await db.frames.put(row);
    delta += row.bytes - frame.bytes;
  }
  return delta;
}

async function deleteWhere(
  db: StorageDatabase,
  index: 'projectId' | 'sourceAssetId',
  key: string,
): Promise<number> {
  let bytes = 0;
  await db.frames
    .where(index)
    .equals(key)
    .each((frame) => {
      bytes += frame.bytes;
    });
  await db.frames.where(index).equals(key).delete();
  return -bytes;
}

// Cascade helpers below run inside a budgeted write and return byte deltas.

export async function deleteAssetFrames(
  db: StorageDatabase,
  projectId: string,
  sourceAssetId: string,
): Promise<number> {
  const removed = await deleteWhere(db, 'sourceAssetId', sourceAssetId);
  return removed + (await writeOrder(db, await orderedFrames(db, projectId)));
}

export function deleteProjectFrames(
  db: StorageDatabase,
  projectId: string,
): Promise<number> {
  return deleteWhere(db, 'projectId', projectId);
}

/** Copies frame references; `assetIds` maps original to copied source asset IDs. */
export async function copyProjectFrames(
  db: StorageDatabase,
  fromProjectId: string,
  toProjectId: string,
  assetIds: ReadonlyMap<string, string>,
): Promise<number> {
  const createdAt = Date.now();
  const rows = (await orderedFrames(db, fromProjectId)).map((frame) => {
    const sourceAssetId = assetIds.get(frame.sourceAssetId);
    if (!sourceAssetId)
      throw new Error('A frame references a missing source asset.');
    return storeFrame({
      ...frame,
      id: crypto.randomUUID(),
      projectId: toProjectId,
      sourceAssetId,
      createdAt,
    });
  });
  await db.frames.bulkAdd(rows);
  return rows.reduce((sum, row) => sum + row.bytes, 0);
}

export class FrameRepository {
  private readonly write: BudgetedWrite;

  constructor(
    private readonly db: StorageDatabase,
    options: RepositoryOptions = {},
  ) {
    this.write = budgetedWriter(db, options).write;
  }

  /** Frames of a project in their dense `order`. */
  listFrames(projectId: string): Promise<Stored<Frame>[]> {
    return orderedFrames(this.db, projectId);
  }

  countFramesForAsset(sourceAssetId: string): Promise<number> {
    return this.db.frames.where('sourceAssetId').equals(sourceAssetId).count();
  }

  /** Appends frames after the project's existing frames, in input order. */
  async createFrames(
    projectId: string,
    inputs: FrameInput[],
  ): Promise<Stored<Frame>[]> {
    if (!inputs.length) return [];
    return this.write(async () => {
      let delta = await touchProject(this.db, projectId);
      let order = await this.db.frames
        .where('projectId')
        .equals(projectId)
        .count();
      const createdAt = Date.now();
      const rows: Stored<Frame>[] = [];
      for (const input of inputs) {
        const placement = input.placement ?? null;
        validatePlacement(placement);
        await validateSource(
          this.db,
          projectId,
          input.sourceAssetId,
          input.sourceRect,
        );
        const row = storeFrame({
          id: crypto.randomUUID(),
          projectId,
          sourceAssetId: input.sourceAssetId,
          order: order++,
          sourceRect: input.sourceRect,
          edits: input.edits ?? [],
          placement,
          createdAt,
        });
        rows.push(row);
        delta += row.bytes;
      }
      await this.db.frames.bulkAdd(rows);
      return { result: rows, delta };
    });
  }

  /** Replaces the given fields of each frame; omitted fields are kept. */
  async updateFrames(
    projectId: string,
    changes: FramePatch[],
  ): Promise<Stored<Frame>[]> {
    if (!changes.length) return [];
    return this.write(async () => {
      let delta = await touchProject(this.db, projectId);
      const rows: Stored<Frame>[] = [];
      for (const change of changes) {
        const frame = await this.db.frames.get(change.id);
        if (!frame || frame.projectId !== projectId)
          throw new Error('Frame not found in this project.');
        const placement =
          change.placement === undefined ? frame.placement : change.placement;
        const sourceRect = change.sourceRect ?? frame.sourceRect;
        validatePlacement(placement);
        await validateSource(
          this.db,
          projectId,
          frame.sourceAssetId,
          sourceRect,
        );
        const row = storeFrame({
          ...frame,
          sourceRect,
          edits: change.edits ?? frame.edits,
          placement,
        });
        await this.db.frames.put(row);
        rows.push(row);
        delta += row.bytes - frame.bytes;
      }
      return { result: rows, delta };
    });
  }

  /** Deletes frames and closes the gaps so order stays 0..n-1. */
  async deleteFrames(projectId: string, ids: string[]): Promise<void> {
    if (!ids.length) return;
    await this.write(async () => {
      let delta = await touchProject(this.db, projectId);
      for (const id of new Set(ids)) {
        const frame = await this.db.frames.get(id);
        if (!frame || frame.projectId !== projectId)
          throw new Error('Frame not found in this project.');
        await this.db.frames.delete(id);
        delta -= frame.bytes;
      }
      delta += await writeOrder(
        this.db,
        await orderedFrames(this.db, projectId),
      );
      return { result: undefined, delta };
    });
  }

  /** `orderedIds` must list every frame of the project exactly once. */
  async reorderFrames(projectId: string, orderedIds: string[]): Promise<void> {
    await this.write(async () => {
      const delta = await touchProject(this.db, projectId);
      const frames = await orderedFrames(this.db, projectId);
      const byId = new Map(frames.map((frame) => [frame.id, frame]));
      const next = orderedIds.flatMap((id) => {
        const frame = byId.get(id);
        byId.delete(id);
        return frame ? [frame] : [];
      });
      if (next.length !== frames.length || orderedIds.length !== frames.length)
        throw new Error(
          'The frame list changed. Reload frames before reordering.',
        );
      return {
        result: undefined,
        delta: delta + (await writeOrder(this.db, next)),
      };
    });
  }
}
