// @vitest-environment node
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { GIFEncoder } from 'gifenc';
import { StorageDatabase } from '../database/storage-database';
import { ProjectRepository } from './project-repository';
import { importAnimatedGif } from './animated-import';
import { encodePng } from '../export/animated-codec';
import { snapshotProject } from './project-portability';
import {
  decodeProjectArchive,
  encodeProjectArchive,
} from '../../core/archive/archive-codec';

let db: StorageDatabase;
let projectId: string;
beforeEach(async () => {
  db = new StorageDatabase('gif-import-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const project = await new ProjectRepository(db, {
    estimate: async () => null,
  }).createProject('GIF project');
  projectId = project.id;
});
afterEach(() => db.delete());
function fixture() {
  const gif = GIFEncoder();
  for (let index = 0; index < 2; index++)
    gif.writeFrame(new Uint8Array([index]), 1, 1, {
      palette: [
        [255, 0, 0],
        [0, 255, 0],
      ],
      delay: 100 + index * 100,
      transparent: false,
      transparentIndex: 0,
      dispose: 1,
      repeat: 0,
    });
  gif.finish();
  const bytes = gif.bytes();
  const file = new File([bytes], 'walk.gif', { type: 'image/gif' });
  return {
    file,
    bytes,
    data: {
      width: 1,
      height: 1,
      sheets: [
        {
          blob: new Blob(
            [
              encodePng(
                new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]),
                2,
                1,
              ),
            ],
            { type: 'image/png' },
          ),
          width: 2,
          height: 1,
        },
      ],
      frames: [
        {
          sheet: 0,
          rect: { x: 0, y: 0, width: 1, height: 1 },
          durationMs: 100,
        },
        {
          sheet: 0,
          rect: { x: 1, y: 0, width: 1, height: 1 },
          durationMs: 200,
        },
      ],
    },
  };
}
it('preserves original GIF bytes, references, durations and accounting through backup/restore parsing', async () => {
  const { file, bytes, data } = fixture();
  const animation = await importAnimatedGif(db, projectId, file, data, {
    estimate: async () => null,
  });
  expect(animation.frameDurationsMs).toEqual([100, 200]);
  const snapshot = await snapshotProject(db, projectId);
  expect(snapshot.frames).toHaveLength(2);
  expect(snapshot.assets).toHaveLength(2);
  expect(
    new Uint8Array(
      await snapshot.assets
        .find((asset) => asset.blob.type === 'image/gif')!
        .blob.arrayBuffer(),
    ),
  ).toEqual(bytes);
  const reparsed = await decodeProjectArchive(
    await encodeProjectArchive(snapshot),
  );
  expect(reparsed.animations[0]?.frameDurationsMs).toEqual([100, 200]);
  let accounted = 0;
  for (const table of [
    db.projects,
    db.assets,
    db.frames,
    db.collections,
    db.animations,
  ])
    await table.each((row: { bytes: number }) => {
      accounted += row.bytes;
    });
  expect((await db.usage.get('total'))?.bytes).toBe(accounted);
});
it('rolls back the complete import on storage exhaustion or cancellation', async () => {
  const { file, data } = fixture();
  const before = (await db.usage.get('total'))!.bytes;
  await expect(
    importAnimatedGif(db, projectId, file, data, {
      estimate: async () => null,
      limitBytes: before + 1,
    }),
  ).rejects.toThrow(/storage limit/);
  expect(await db.assets.count()).toBe(0);
  expect(await db.frames.count()).toBe(0);
  expect(await db.animations.count()).toBe(0);
  expect((await db.usage.get('total'))?.bytes).toBe(before);
  const controller = new AbortController();
  db.assets.hook('creating', () => {
    controller.abort();
  });
  await expect(
    importAnimatedGif(db, projectId, file, data, {
      estimate: async () => null,
      signal: controller.signal,
    }),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(await db.assets.count()).toBe(0);
  expect(await db.collections.count()).toBe(0);
  expect((await db.usage.get('total'))?.bytes).toBe(before);
});
