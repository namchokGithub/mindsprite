// @vitest-environment node
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { StorageDatabase } from '../database/storage-database';
import { ProjectRepository } from './project-repository';
import { FrameRepository } from './frame-repository';
import { AnimationRepository } from './animation-repository';
import { restoreProject, snapshotProject } from './project-portability';

let db: StorageDatabase;
let projects: ProjectRepository;
const options = { estimate: async () => null };
beforeEach(() => {
  db = new StorageDatabase('portability-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  projects = new ProjectRepository(db, options);
});
afterEach(async () => {
  await db.delete();
});
async function fixture() {
  const project = await projects.createProject('Hero');
  const sourceId = crypto.randomUUID();
  const png = Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
    ),
    (c) => c.charCodeAt(0),
  );
  await projects.addSourceAsset({
    id: sourceId,
    projectId: project.id,
    name: 'pixel.png',
    blob: new Blob([png], { type: 'image/png' }),
    width: 1,
    height: 1,
  });
  const [frame] = await new FrameRepository(db, options).createFrames(
    project.id,
    [
      {
        sourceAssetId: sourceId,
        sourceRect: { x: 0, y: 0, width: 1, height: 1 },
      },
    ],
  );
  if (!frame) throw new Error('Missing fixture frame');
  const animations = new AnimationRepository(db, options);
  const collection = await animations.saveCollection(project.id, {
    id: crypto.randomUUID(),
    projectId: project.id,
    name: 'Hero',
    frameIds: [frame.id],
    directions: ['south'],
    revision: 0,
  });
  await animations.saveAnimation(project.id, {
    id: crypto.randomUUID(),
    projectId: project.id,
    collectionId: collection.id,
    name: 'Idle',
    action: 'idle',
    direction: 'south',
    fps: 12,
    loopMode: 'loop',
    frameIds: [frame.id, frame.id],
    revision: 0,
  });
  await projects.saveWorkspaceLayout(project.id, {
    explorerWidth: 270,
    inspectorWidth: 280,
    explorerCollapsed: false,
    inspectorCollapsed: true,
  });
  return snapshotProject(db, project.id);
}
const usage = async () => (await db.usage.get('total'))?.bytes ?? 0;
async function expectLedger() {
  let total = 0;
  for (const table of [
    db.projects,
    db.assets,
    db.frames,
    db.collections,
    db.animations,
    db.workspaces,
    db.drafts,
  ])
    await table.each((row: { bytes: number }) => {
      total += row.bytes;
    });
  expect(await usage()).toBe(total);
}
it('snapshots committed rows and restores conflict-free copies with remapped references and exact accounting', async () => {
  const snapshot = await fixture();
  expect('bytes' in snapshot.project).toBe(false);
  expect('bytes' in snapshot.assets[0]!).toBe(false);
  const first = await restoreProject(db, snapshot, options);
  const second = await restoreProject(db, snapshot, options);
  expect(new Set([snapshot.project.id, first.id, second.id]).size).toBe(3);
  expect(first.name).toBe('Hero (restored)');
  const copy = await snapshotProject(db, first.id);
  expect(copy.assets[0]!.id).not.toBe(snapshot.assets[0]!.id);
  expect(copy.frames[0]!.sourceAssetId).toBe(copy.assets[0]!.id);
  expect(copy.collections[0]!.frameIds).toEqual([copy.frames[0]!.id]);
  expect(copy.animations[0]!.frameIds).toEqual([
    copy.frames[0]!.id,
    copy.frames[0]!.id,
  ]);
  expect(copy.animations[0]!.collectionId).toBe(copy.collections[0]!.id);
  expect(copy.workspace?.projectId).toBe(first.id);
  expect(new Uint8Array(await copy.assets[0]!.blob.arrayBuffer())).toEqual(
    new Uint8Array(await snapshot.assets[0]!.blob.arrayBuffer()),
  );
  await projects.clearProjectData(first.id);
  expect((await snapshotProject(db, snapshot.project.id)).animations).toEqual(
    snapshot.animations,
  );
  expect(await db.projects.count()).toBe(2);
  await expectLedger();
});
it('rolls back budget failures and invalid references without changing existing records', async () => {
  const snapshot = await fixture();
  const baseline = await usage();
  await expect(
    restoreProject(db, snapshot, { ...options, limitBytes: baseline + 1 }),
  ).rejects.toThrow(/limit/);
  expect(await usage()).toBe(baseline);
  expect(await db.projects.count()).toBe(1);
  const broken = {
    ...snapshot,
    frames: snapshot.frames.map((frame) => ({
      ...frame,
      sourceAssetId: 'missing',
    })),
  };
  await expect(restoreProject(db, broken, options)).rejects.toThrow(
    /missing source/,
  );
  expect(await usage()).toBe(baseline);
  expect(await db.projects.count()).toBe(1);
  await expectLedger();
});
it('preserves existing projects after a browser quota error or cancellation during restore', async () => {
  const snapshot = await fixture();
  const baseline = await usage();
  const fail = () => {
    throw new DOMException('Full', 'QuotaExceededError');
  };
  db.assets.hook('creating', fail);
  await expect(restoreProject(db, snapshot, options)).rejects.toThrow(
    /Browser storage is full/,
  );
  db.assets.hook('creating').unsubscribe(fail);
  expect(await db.projects.count()).toBe(1);
  expect(await usage()).toBe(baseline);
  const controller = new AbortController();
  await expect(
    restoreProject(db, snapshot, {
      ...options,
      signal: controller.signal,
      estimate: async () => {
        controller.abort();
        return null;
      },
    }),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(await db.projects.count()).toBe(1);
  expect(await usage()).toBe(baseline);
  await expectLedger();
});

it('aborts the actual transaction when cancellation arrives during its final ledger write', async () => {
  const snapshot = await fixture();
  const baseline = await usage();
  const controller = new AbortController();
  // The ledger runs after the restore callback's final signal check.
  const cancel = () => {
    controller.abort();
  };
  db.usage.hook('updating', cancel);
  try {
    await expect(
      restoreProject(db, snapshot, { ...options, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    db.usage.hook('updating').unsubscribe(cancel);
  }
  expect(await db.projects.count()).toBe(1);
  expect(await db.assets.count()).toBe(1);
  expect(await usage()).toBe(baseline);
  await expectLedger();
});
