import Dexie from 'dexie';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '../../core/models/animation';
import type { Frame } from '../../core/models/frame';
import type { SourceAsset, Stored } from '../../core/models/project';
import { inspectImageBlob } from '../../core/image/image-validation';
import { inspectGif } from '../../core/image/gif';
import type { StorageDatabase } from '../database/storage-database';
import type { GifImportData } from '../import/gif-import';
import {
  budgetedWriter,
  metadataBytes,
  touchProject,
  type RepositoryOptions,
} from './storage-ledger';

function check(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException('Import cancelled.', 'AbortError');
}
function stored<T>(value: T): Stored<T> {
  return { ...value, bytes: metadataBytes(value) };
}
function storedAsset(value: SourceAsset): Stored<SourceAsset> {
  const { blob, ...metadata } = value;
  return {
    ...value,
    bytes: blob.size + metadataBytes({ ...metadata, type: blob.type }),
  };
}

/** Preserve original GIF and commit derived sources, frames and animation atomically. */
export async function importAnimatedGif(
  db: StorageDatabase,
  projectId: string,
  file: File,
  data: GifImportData,
  options: RepositoryOptions & { signal?: AbortSignal } = {},
) {
  check(options.signal);
  if (!file.name.trim() || file.name.length > 200)
    throw new Error('Invalid GIF name.');
  const original = inspectGif(new Uint8Array(await file.arrayBuffer()));
  if (
    original.width !== data.width ||
    original.height !== data.height ||
    original.frameCount !== data.frames.length ||
    !data.sheets.length ||
    data.sheets.length > data.frames.length
  )
    throw new Error('GIF data does not match its source.');
  let decodedBytes = 0;
  for (const sheet of data.sheets) {
    check(options.signal);
    const header = await inspectImageBlob(sheet.blob);
    decodedBytes += sheet.blob.size;
    if (
      header.type !== 'image/png' ||
      header.width !== sheet.width ||
      header.height !== sheet.height ||
      decodedBytes > 128_000_000
    )
      throw new Error('Invalid decoded GIF source.');
  }
  for (const frame of data.frames) {
    const sheet = data.sheets[frame.sheet];
    const r = frame.rect;
    if (
      !Number.isSafeInteger(frame.sheet) ||
      !sheet ||
      !Number.isSafeInteger(frame.durationMs) ||
      frame.durationMs < 1 ||
      frame.durationMs > 60000 ||
      ![r.x, r.y, r.width, r.height].every(Number.isSafeInteger) ||
      r.x < 0 ||
      r.y < 0 ||
      r.width !== data.width ||
      r.height !== data.height ||
      r.x + r.width > sheet.width ||
      r.y + r.height > sheet.height
    )
      throw new Error('Invalid decoded GIF frame.');
  }
  const now = Date.now();
  const base = file.name.replace(/\.gif$/i, '').slice(0, 100) || 'Imported GIF';
  const source = (blob: Blob, name: string, width: number, height: number) =>
    storedAsset({
      id: crypto.randomUUID(),
      projectId,
      name,
      width,
      height,
      blob,
      createdAt: now,
    });
  const originalAsset = source(
    file.slice(0, file.size, 'image/gif'),
    file.name,
    data.width,
    data.height,
  );
  const sheets = data.sheets.map((sheet, index) =>
    source(
      sheet.blob,
      `${base} frames ${index + 1}.png`,
      sheet.width,
      sheet.height,
    ),
  );
  let abortWrite: (() => void) | undefined;
  try {
    return await budgetedWriter(db, options).write(async () => {
      check(options.signal);
      const transaction = Dexie.currentTransaction;
      if (!transaction) throw new Error('Import transaction unavailable.');
      abortWrite = () => {
        if (transaction.active) transaction.abort();
      };
      options.signal?.addEventListener('abort', abortWrite, { once: true });
      let delta = await touchProject(db, projectId);
      const order = await db.frames
        .where('projectId')
        .equals(projectId)
        .count();
      const frames = data.frames.map((frame, index) =>
        stored<Frame>({
          id: crypto.randomUUID(),
          projectId,
          sourceAssetId: sheets[frame.sheet]!.id,
          order: order + index,
          sourceRect: frame.rect,
          edits: [],
          placement: null,
          createdAt: now,
        }),
      );
      const collection = stored<SpriteCollection>({
        id: crypto.randomUUID(),
        projectId,
        name: base,
        directions: ['down'],
        frameIds: frames.map((frame) => frame.id),
        revision: 1,
      });
      const animation = stored<SpriteAnimation>({
        id: crypto.randomUUID(),
        projectId,
        collectionId: collection.id,
        name: base,
        action: 'idle',
        direction: 'down',
        fps: 10,
        loopMode: 'loop',
        frameIds: frames.map((frame) => frame.id),
        frameDurationsMs: data.frames.map((frame) => frame.durationMs),
        revision: 1,
      });
      await db.assets.bulkAdd([originalAsset, ...sheets]);
      await db.frames.bulkAdd(frames);
      await db.collections.add(collection);
      await db.animations.add(animation);
      delta += [
        originalAsset,
        ...sheets,
        ...frames,
        collection,
        animation,
      ].reduce((sum, row) => sum + row.bytes, 0);
      check(options.signal);
      return { result: animation, delta };
    });
  } catch (error) {
    check(options.signal);
    throw error;
  } finally {
    if (abortWrite) options.signal?.removeEventListener('abort', abortWrite);
  }
}
