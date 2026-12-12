import { validateDurations } from '../../core/animation/playback';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '../../core/models/animation';
import type { Stored } from '../../core/models/project';
import type { StorageDatabase } from '../database/storage-database';
import {
  budgetedWriter,
  metadataBytes,
  touchProject,
  type BudgetedWrite,
  type RepositoryOptions,
} from './storage-ledger';

export class AnimationConflictError extends Error {
  constructor() {
    super('Animation data changed elsewhere. Reload and try again.');
    this.name = 'AnimationConflictError';
  }
}

function name(value: string): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120)
    throw new Error('Names must contain 1–120 characters.');
  return value.trim();
}

function revision(
  input: { revision: number; projectId: string },
  previous: { revision: number; projectId: string } | undefined,
  projectId: string,
): number {
  if (
    input.projectId !== projectId ||
    (previous && previous.projectId !== projectId)
  )
    throw new Error('Animation data belongs to another project.');
  if (
    !Number.isSafeInteger(input.revision) ||
    input.revision < 0 ||
    input.revision !== (previous?.revision ?? 0)
  )
    throw new AnimationConflictError();
  return input.revision + 1;
}

function stored<T extends SpriteCollection | SpriteAnimation>(
  value: T,
): Stored<T> {
  return { ...value, bytes: metadataBytes(value) };
}

async function validateFrames(
  db: StorageDatabase,
  projectId: string,
  ids: string[],
): Promise<void> {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id))
    throw new Error('Invalid frame references.');
  const frames = await db.frames.bulkGet([...new Set(ids)]);
  if (frames.some((frame) => !frame || frame.projectId !== projectId))
    throw new Error('A frame is missing from this project.');
}

export class AnimationRepository {
  private readonly write: BudgetedWrite;
  constructor(
    private readonly db: StorageDatabase,
    options: RepositoryOptions = {},
  ) {
    this.write = budgetedWriter(db, options).write;
  }

  listCollections(projectId: string): Promise<Stored<SpriteCollection>[]> {
    return this.db.collections.where('projectId').equals(projectId).toArray();
  }

  listAnimations(projectId: string): Promise<Stored<SpriteAnimation>[]> {
    return this.db.animations.where('projectId').equals(projectId).toArray();
  }

  async saveCollection(
    projectId: string,
    input: SpriteCollection,
  ): Promise<Stored<SpriteCollection>> {
    return this.write(async () => {
      const previous = await this.db.collections.get(input.id);
      const nextRevision = revision(input, previous, projectId);
      if (typeof input.id !== 'string' || !input.id)
        throw new Error('Invalid collection ID.');
      await validateFrames(this.db, projectId, input.frameIds);
      if (new Set(input.frameIds).size !== input.frameIds.length)
        throw new Error('Collection frame references must be unique.');
      if (!Array.isArray(input.directions) || !input.directions.length)
        throw new Error('At least one direction is required.');
      const directions = input.directions.map(name);
      if (new Set(directions).size !== directions.length)
        throw new Error('Direction names must be unique.');
      const frameIds = [...input.frameIds];
      const row = stored<SpriteCollection>({
        id: input.id,
        projectId,
        name: name(input.name),
        directions,
        frameIds,
        revision: nextRevision,
      });
      let delta = await touchProject(this.db, projectId);
      // Membership and direction changes also update affected sequences atomically.
      const animations = await this.db.animations
        .where('collectionId')
        .equals(input.id)
        .toArray();
      for (const animation of animations) {
        const sequence = animation.frameIds.filter((id) =>
          frameIds.includes(id),
        );
        const direction = directions.includes(animation.direction)
          ? animation.direction
          : directions[0]!;
        if (
          direction === animation.direction &&
          sequence.length === animation.frameIds.length
        )
          continue;
        const { bytes, ...value } = animation;
        const updated = stored({
          ...value,
          direction,
          frameIds: sequence,
          ...(animation.frameDurationsMs
            ? {
                frameDurationsMs: animation.frameDurationsMs.filter((_, i) =>
                  frameIds.includes(animation.frameIds[i]!),
                ),
              }
            : {}),
          revision: animation.revision + 1,
        });
        await this.db.animations.put(updated);
        delta += updated.bytes - bytes;
      }
      await this.db.collections.put(row);
      delta += row.bytes - (previous?.bytes ?? 0);
      return { result: row, delta };
    });
  }

  async saveAnimation(
    projectId: string,
    input: SpriteAnimation,
  ): Promise<Stored<SpriteAnimation>> {
    return this.write(async () => {
      const previous = await this.db.animations.get(input.id);
      const nextRevision = revision(input, previous, projectId);
      if (typeof input.id !== 'string' || !input.id)
        throw new Error('Invalid animation ID.');
      const collection = await this.db.collections.get(input.collectionId);
      if (!collection || collection.projectId !== projectId)
        throw new Error('Collection not found in this project.');
      await validateFrames(this.db, projectId, input.frameIds);
      if (input.frameIds.some((id) => !collection.frameIds.includes(id)))
        throw new Error('Sequence frames must belong to the collection.');
      validateDurations(input.frameIds.length, input.frameDurationsMs);
      if (!Number.isFinite(input.fps) || input.fps < 1 || input.fps > 60)
        throw new Error('FPS must be between 1 and 60.');
      if (!['loop', 'once', 'ping-pong'].includes(input.loopMode))
        throw new Error('Invalid playback mode.');
      if (!collection.directions.includes(input.direction))
        throw new Error('Choose a direction from this collection.');
      const row = stored<SpriteAnimation>({
        id: input.id,
        projectId,
        collectionId: collection.id,
        name: name(input.name),
        action: name(input.action),
        direction: input.direction,
        fps: input.fps,
        loopMode: input.loopMode,
        frameIds: [...input.frameIds],
        ...(input.frameDurationsMs
          ? { frameDurationsMs: [...input.frameDurationsMs] }
          : {}),
        revision: nextRevision,
      });
      const delta = await touchProject(this.db, projectId);
      await this.db.animations.put(row);
      return { result: row, delta: delta + row.bytes - (previous?.bytes ?? 0) };
    });
  }

  async deleteAnimation(
    projectId: string,
    id: string,
    expectedRevision?: number,
  ): Promise<void> {
    await this.write(async () => {
      const row = await this.db.animations.get(id);
      if (!row || row.projectId !== projectId)
        throw new Error('Animation not found in this project.');
      if (expectedRevision !== undefined && expectedRevision !== row.revision)
        throw new AnimationConflictError();
      const delta = await touchProject(this.db, projectId);
      await this.db.animations.delete(id);
      return { result: undefined, delta: delta - row.bytes };
    });
  }

  async deleteCollection(
    projectId: string,
    id: string,
    expectedRevision?: number,
  ): Promise<void> {
    await this.write(async () => {
      const row = await this.db.collections.get(id);
      if (!row || row.projectId !== projectId)
        throw new Error('Collection not found in this project.');
      if (expectedRevision !== undefined && expectedRevision !== row.revision)
        throw new AnimationConflictError();
      let delta = await touchProject(this.db, projectId);
      const animations = await this.db.animations
        .where('collectionId')
        .equals(id)
        .toArray();
      delta -=
        row.bytes + animations.reduce((sum, value) => sum + value.bytes, 0);
      await this.db.animations.bulkDelete(animations.map((value) => value.id));
      await this.db.collections.delete(id);
      return { result: undefined, delta };
    });
  }
}

/** Called inside the frame write transaction, including source-asset deletion. */
export async function pruneAnimationFrames(
  db: StorageDatabase,
  projectId: string,
): Promise<number> {
  const existing = new Set(
    await db.frames.where('projectId').equals(projectId).primaryKeys(),
  );
  let delta = 0;
  for (const table of [db.collections, db.animations]) {
    const rows = await table.where('projectId').equals(projectId).toArray();
    for (const old of rows) {
      const frameIds = old.frameIds.filter((id) => existing.has(id));
      if (frameIds.length === old.frameIds.length) continue;
      const { bytes, ...value } = old;
      const durationPatch =
        'frameDurationsMs' in old && old.frameDurationsMs
          ? {
              frameDurationsMs: old.frameDurationsMs.filter((_, i) =>
                existing.has(old.frameIds[i]!),
              ),
            }
          : {};
      const next = stored({
        ...value,
        ...durationPatch,
        frameIds,
        revision: old.revision + 1,
      });
      // The common update shape avoids mixing the two table row types.
      await table.update(old.id, {
        frameIds,
        ...durationPatch,
        revision: next.revision,
        bytes: next.bytes,
      });
      delta += next.bytes - bytes;
    }
  }
  return delta;
}

export async function deleteProjectAnimations(
  db: StorageDatabase,
  projectId: string,
): Promise<number> {
  let bytes = 0;
  for (const table of [db.collections, db.animations]) {
    await table
      .where('projectId')
      .equals(projectId)
      .each((row) => {
        bytes += row.bytes;
      });
    await table.where('projectId').equals(projectId).delete();
  }
  return -bytes;
}

export async function copyProjectAnimations(
  db: StorageDatabase,
  from: string,
  to: string,
  frameIds: ReadonlyMap<string, string>,
): Promise<number> {
  let bytes = 0;
  const collections = new Map<string, string>();
  const mapFrames = (ids: string[]) =>
    ids.map((id) => {
      const copied = frameIds.get(id);
      if (!copied) throw new Error('An animation references a missing frame.');
      return copied;
    });
  for (const collection of await db.collections
    .where('projectId')
    .equals(from)
    .toArray()) {
    const id = crypto.randomUUID();
    collections.set(collection.id, id);
    const row = stored({
      id,
      projectId: to,
      name: collection.name,
      directions: collection.directions,
      revision: 1,
      frameIds: mapFrames(collection.frameIds),
    });
    await db.collections.add(row);
    bytes += row.bytes;
  }
  for (const animation of await db.animations
    .where('projectId')
    .equals(from)
    .toArray()) {
    const collectionId = collections.get(animation.collectionId);
    if (!collectionId)
      throw new Error('An animation references a missing collection.');
    const row = stored({
      id: crypto.randomUUID(),
      projectId: to,
      collectionId,
      name: animation.name,
      action: animation.action,
      direction: animation.direction,
      fps: animation.fps,
      loopMode: animation.loopMode,
      revision: 1,
      frameIds: mapFrames(animation.frameIds),
      ...(animation.frameDurationsMs
        ? { frameDurationsMs: [...animation.frameDurationsMs] }
        : {}),
    });
    await db.animations.add(row);
    bytes += row.bytes;
  }
  return bytes;
}
