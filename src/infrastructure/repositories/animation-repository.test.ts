// @vitest-environment node
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { SpriteAnimation } from '../../core/models/animation';
import { StorageDatabase } from '../database/storage-database';
import { AnimationRepository } from './animation-repository';
import { FrameRepository } from './frame-repository';
import { ProjectRepository } from './project-repository';

let db: StorageDatabase;
let factory: IDBFactory;
let animations: AnimationRepository;
let frames: FrameRepository;
let projects: ProjectRepository;
const options = { estimate: async () => null };
beforeEach(() => {
  factory = new IDBFactory();
  db = new StorageDatabase('animation-test', {
    indexedDB: factory,
    IDBKeyRange,
  });
  animations = new AnimationRepository(db, options);
  frames = new FrameRepository(db, options);
  projects = new ProjectRepository(db, options);
});
afterEach(async () => {
  await db.delete();
});
const usage = async () => (await db.usage.get('total'))?.bytes ?? 0;
async function expectLedger() {
  let bytes = 0;
  for (const table of [
    db.projects,
    db.assets,
    db.drafts,
    db.workspaces,
    db.frames,
    db.collections,
    db.animations,
  ])
    await table.each((row: { bytes: number }) => {
      bytes += row.bytes;
    });
  expect(await usage()).toBe(bytes);
}
async function fixture() {
  const project = await projects.createProject('Sprite');
  const sourceId = crypto.randomUUID();
  await projects.addSourceAsset({
    id: sourceId,
    projectId: project.id,
    name: 'sprite.png',
    width: 32,
    height: 16,
    blob: new Blob(['pixels']),
  });
  const rows = await frames.createFrames(
    project.id,
    [0, 16].map((x) => ({
      sourceAssetId: sourceId,
      sourceRect: { x, y: 0, width: 16, height: 16 },
    })),
  );
  const collection = await animations.saveCollection(project.id, {
    id: crypto.randomUUID(),
    projectId: project.id,
    name: 'Hero',
    frameIds: rows.map((row) => row.id),
    directions: ['south', 'north'],
    revision: 0,
  });
  const animation = await animations.saveAnimation(project.id, {
    id: crypto.randomUUID(),
    projectId: project.id,
    collectionId: collection.id,
    name: 'Walk south',
    action: 'walk',
    direction: 'south',
    fps: 12,
    loopMode: 'loop',
    frameIds: [rows[0]!.id, rows[1]!.id, rows[0]!.id],
    revision: 0,
  });
  return { project, sourceId, rows, collection, animation };
}

it('upgrades v3 without changing source/frame records or the ledger', async () => {
  const legacy = new Dexie(db.name, { indexedDB: factory, IDBKeyRange });
  legacy.version(3).stores({
    projects: 'id, updatedAt',
    assets: 'id, projectId',
    drafts: 'projectId',
    usage: 'id',
    workspaces: 'projectId',
    frames: 'id, projectId, sourceAssetId, [projectId+order]',
  });
  const frame = {
    id: 'frame',
    projectId: 'project',
    sourceAssetId: 'source',
    order: 0,
    sourceRect: { x: 0, y: 0, width: 1, height: 1 },
    edits: [],
    placement: null,
    createdAt: 1,
    bytes: 80,
  };
  await legacy.table('projects').put({
    id: 'project',
    name: 'Old',
    createdAt: 1,
    updatedAt: 1,
    revision: 0,
    bytes: 50,
  });
  await legacy.table('assets').put({
    id: 'source',
    projectId: 'project',
    name: 'old.png',
    blob: new Blob(['old']),
    width: 1,
    height: 1,
    createdAt: 1,
    bytes: 50,
  });
  await legacy.table('frames').put(frame);
  await legacy.table('usage').put({ id: 'total', bytes: 180 });
  legacy.close();
  await db.open();
  expect(db.verno).toBe(4);
  expect(await db.frames.get('frame')).toEqual(frame);
  expect(await (await db.assets.get('source'))!.blob.text()).toBe('old');
  expect(await animations.listCollections('project')).toEqual([]);
  expect(await animations.listAnimations('project')).toEqual([]);
  expect(await usage()).toBe(180);
});

it('validates ownership, collection membership, timing, directions, and stale edits atomically', async () => {
  const { project, collection, animation } = await fixture();
  const other = await fixture();
  const before = await usage();
  for (const patch of [
    { fps: 0 },
    { fps: 61 },
    { fps: NaN },
    { direction: 'east' },
    { frameIds: ['missing'] },
    { collectionId: other.collection.id },
    { projectId: other.project.id },
    { loopMode: 'invalid' },
  ])
    await expect(
      animations.saveAnimation(project.id, {
        ...animation,
        ...patch,
      } as SpriteAnimation),
    ).rejects.toThrow();
  for (const patch of [
    { frameIds: [other.rows[0]!.id] },
    { directions: [] },
    { directions: ['south', 'south'] },
    { frameIds: [collection.frameIds[0]!, collection.frameIds[0]!] },
  ])
    await expect(
      animations.saveCollection(project.id, { ...collection, ...patch }),
    ).rejects.toThrow();
  expect(await usage()).toBe(before);
  const saved = await animations.saveAnimation(project.id, {
    ...animation,
    name: 'Run',
  });
  expect(saved.revision).toBe(animation.revision + 1);
  await expect(animations.saveAnimation(project.id, animation)).rejects.toThrow(
    /changed elsewhere/,
  );
  await expect(
    animations.deleteAnimation(project.id, saved.id, animation.revision),
  ).rejects.toThrow(/changed elsewhere/);
  await expect(
    animations.deleteCollection(other.project.id, collection.id),
  ).rejects.toThrow(/not found/);
  db.close();
  await db.open();
  expect(await animations.listAnimations(project.id)).toEqual([saved]);
  await expectLedger();
});

it('remaps copied references and prunes deleted frames without copying pixel data', async () => {
  const { project, rows, collection, animation, sourceId } = await fixture();
  const copy = await projects.duplicateProject(project.id, 'Copy');
  const copiedFrames = await frames.listFrames(copy.id);
  const [copiedCollection] = await animations.listCollections(copy.id);
  const [copiedAnimation] = await animations.listAnimations(copy.id);
  expect(copiedCollection!.id).not.toBe(collection.id);
  expect(copiedCollection!.frameIds).toEqual(copiedFrames.map((row) => row.id));
  expect(copiedAnimation).toMatchObject({
    collectionId: copiedCollection!.id,
    fps: 12,
    frameIds: [copiedFrames[0]!.id, copiedFrames[1]!.id, copiedFrames[0]!.id],
  });
  expect(await db.assets.count()).toBe(2);
  await expectLedger();
  await frames.deleteFrames(project.id, [rows[0]!.id]);
  const [pruned] = await animations.listAnimations(project.id);
  expect(pruned!.frameIds).toEqual([rows[1]!.id]);
  expect(pruned!.revision).toBe(animation.revision + 1);
  const changedCollection = (await animations.listCollections(project.id))[0]!;
  await animations.saveCollection(project.id, {
    ...changedCollection,
    directions: ['east'],
  });
  expect((await animations.listAnimations(project.id))[0]!.direction).toBe(
    'east',
  );
  await projects.deleteSourceAsset(project.id, sourceId, 'sprite.png');
  expect((await animations.listAnimations(project.id))[0]!.frameIds).toEqual(
    [],
  );
  expect((await animations.listAnimations(copy.id))[0]!.frameIds).toHaveLength(
    3,
  );
  await expectLedger();
  await projects.clearProjectData(copy.id);
  expect(await animations.listAnimations(copy.id)).toEqual([]);
  expect(await animations.listCollections(copy.id)).toEqual([]);
  await expectLedger();
  const latest = (await animations.listCollections(project.id))[0]!;
  await animations.deleteCollection(project.id, latest.id, latest.revision);
  expect(await animations.listAnimations(project.id)).toEqual([]);
  await expectLedger();
  await projects.clearAllProjectData();
  expect(await usage()).toBe(0);
  expect(await db.collections.count()).toBe(0);
  expect(await db.animations.count()).toBe(0);
});

it('rolls back sequence, collection cascades and recency on budget or quota errors', async () => {
  const { project, collection, animation } = await fixture();
  const before = await usage();
  const previousProject = await projects.getProject(project.id);
  const full = new AnimationRepository(db, { ...options, limitBytes: before });
  await expect(
    full.saveAnimation(project.id, {
      ...animation,
      frameIds: [...animation.frameIds, ...animation.frameIds],
    }),
  ).rejects.toThrow(/limit/);
  await expect(
    full.saveCollection(project.id, {
      ...collection,
      name: 'A much longer collection name',
    }),
  ).rejects.toThrow(/limit/);
  const fail = () => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError');
  };
  db.usage.hook('updating', fail);
  await expect(
    animations.deleteCollection(project.id, collection.id),
  ).rejects.toThrow(/storage/);
  db.usage.hook('updating').unsubscribe(fail);
  expect(await usage()).toBe(before);
  expect(await animations.listCollections(project.id)).toEqual([collection]);
  expect(await animations.listAnimations(project.id)).toEqual([animation]);
  expect(await projects.getProject(project.id)).toEqual(previousProject);
  await expectLedger();
});

it('persists pivots and custom entry durations through duplication and reference pruning with exact accounting', async () => {
  const { project, rows, collection, animation } = await fixture();
  await frames.updateFrames(project.id, [
    { id: rows[0]!.id, pivot: { x: 0.25, y: 0.75 } },
  ]);
  await expect(
    frames.updateFrames(project.id, [
      { id: rows[0]!.id, pivot: { x: 2, y: 0 } },
    ]),
  ).rejects.toThrow('Pivot');
  const saved = await animations.saveAnimation(project.id, {
    ...animation,
    frameDurationsMs: [50, 100, 200],
  });
  await expect(
    animations.saveAnimation(project.id, { ...saved, frameDurationsMs: [50] }),
  ).rejects.toThrow('durations');
  const copy = await projects.duplicateProject(project.id, 'Copy');
  expect((await frames.listFrames(copy.id))[0]!.pivot).toEqual({
    x: 0.25,
    y: 0.75,
  });
  expect(
    (await animations.listAnimations(copy.id))[0]!.frameDurationsMs,
  ).toEqual([50, 100, 200]);
  await animations.saveCollection(project.id, {
    ...collection,
    frameIds: [rows[0]!.id],
  });
  expect(
    (await animations.listAnimations(project.id))[0]!.frameDurationsMs,
  ).toEqual([50, 200]);
  await frames.deleteFrames(project.id, [rows[0]!.id]);
  expect(
    (await animations.listAnimations(project.id))[0]!.frameDurationsMs,
  ).toEqual([]);
  await expectLedger();
});
