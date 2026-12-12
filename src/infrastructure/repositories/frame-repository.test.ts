// @vitest-environment node
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Frame } from '../../core/models/frame';
import { StorageDatabase } from '../database/storage-database';
import { FrameRepository } from './frame-repository';
import { ProjectRepository } from './project-repository';

let db: StorageDatabase;
let factory: IDBFactory;
let projects: ProjectRepository;
let frames: FrameRepository;

beforeEach(() => {
  factory = new IDBFactory();
  db = new StorageDatabase('mindsprite-frames-test', {
    indexedDB: factory,
    IDBKeyRange,
  });
  projects = new ProjectRepository(db, { estimate: async () => null });
  frames = new FrameRepository(db, { estimate: async () => null });
});
afterEach(async () => {
  await db.delete();
});

const usage = async () => (await db.usage.get('total'))?.bytes ?? 0;

/** The ledger must equal the sum of every accounted row. */
async function accountedBytes(): Promise<number> {
  let sum = 0;
  for (const table of [
    db.projects,
    db.assets,
    db.drafts,
    db.workspaces,
    db.frames,
  ])
    await table.each((row: { bytes: number }) => {
      sum += row.bytes;
    });
  return sum;
}

function utf8Bytes(frame: Frame): number {
  return new TextEncoder().encode(JSON.stringify(frame)).byteLength;
}

async function projectWithAssets(names: string[]) {
  const project = await projects.createProject('Sheet');
  for (const name of names)
    await projects.addSourceAsset({
      id: name,
      projectId: project.id,
      name: `${name}.png`,
      blob: new Blob([`pixels-${name}`], { type: 'image/png' }),
      width: 64,
      height: 32,
    });
  return project;
}

const rect = (x: number) => ({ x, y: 0, width: 16, height: 16 });

it('upgrades a v2 database to v3 without changing saved records or accounting', async () => {
  const legacy = new Dexie(db.name, { indexedDB: factory, IDBKeyRange });
  legacy.version(1).stores({
    projects: 'id, updatedAt',
    assets: 'id, projectId',
    drafts: 'projectId',
    usage: 'id',
  });
  legacy.version(2).stores({ workspaces: 'projectId' });
  const project = {
    id: 'legacy',
    name: 'Legacy',
    createdAt: 1,
    updatedAt: 1,
    revision: 3,
    bytes: 100,
  };
  const workspace = {
    projectId: 'legacy',
    explorerWidth: 280,
    inspectorWidth: 280,
    explorerCollapsed: false,
    inspectorCollapsed: true,
    bytes: 40,
  };
  await legacy.table('projects').add(project);
  await legacy.table('assets').add({
    id: 'legacy-image',
    projectId: 'legacy',
    name: 'old.png',
    blob: new Blob(['old']),
    width: 32,
    height: 32,
    createdAt: 1,
    bytes: 60,
  });
  await legacy.table('workspaces').add(workspace);
  await legacy.table('usage').put({ id: 'total', bytes: 200 });
  legacy.close();

  await db.open();
  expect(db.verno).toBe(3);
  expect(await db.projects.get('legacy')).toEqual(project);
  expect(await db.workspaces.get('legacy')).toEqual(workspace);
  expect(await (await db.assets.get('legacy-image'))?.blob.text()).toBe('old');
  expect(await usage()).toBe(200);
  expect(await frames.listFrames('legacy')).toEqual([]);

  const [frame] = await frames.createFrames('legacy', [
    { sourceAssetId: 'legacy-image', sourceRect: rect(16) },
  ]);
  db.close();
  await db.open();
  expect(await frames.listFrames('legacy')).toEqual([frame]);
});

it('accounts created, updated, and deleted frames as UTF-8 serialized metadata', async () => {
  const project = await projectWithAssets(['a']);
  const before = await usage();
  const created = await frames.createFrames(project.id, [
    { sourceAssetId: 'a', sourceRect: rect(0) },
    { sourceAssetId: 'a', sourceRect: rect(16), placement: null },
  ]);
  expect(created.map((frame) => frame.order)).toEqual([0, 1]);
  expect(created[0]).toMatchObject({ edits: [], placement: null });
  for (const { bytes, ...frame } of created)
    expect(bytes).toBe(utf8Bytes(frame));
  expect(await usage()).toBeGreaterThan(before);
  expect(await usage()).toBe(await accountedBytes());

  const [updated] = await frames.updateFrames(project.id, [
    {
      id: created[0]!.id,
      edits: [
        { type: 'flip', axis: 'horizontal' },
        { type: 'resize', width: 32, height: 32, interpolation: 'nearest' },
      ],
      placement: { canvasWidth: 48, canvasHeight: 48, offsetX: 8, offsetY: 8 },
    },
  ]);
  const { bytes, ...saved } = (await db.frames.get(created[0]!.id))!;
  expect(saved.sourceRect).toEqual(rect(0));
  expect(saved.edits).toHaveLength(2);
  expect(bytes).toBe(utf8Bytes(saved));
  expect(updated!.bytes).toBeGreaterThan(created[0]!.bytes);
  expect(await usage()).toBe(await accountedBytes());

  await frames.deleteFrames(
    project.id,
    created.map((frame) => frame.id),
  );
  expect(await frames.listFrames(project.id)).toEqual([]);
  expect(await usage()).toBe(await accountedBytes());
  await projects.clearAllProjectData();
  expect(await usage()).toBe(0);
});

it('rejects frames outside their source image or outside the project', async () => {
  const project = await projectWithAssets(['a']);
  const other = await projectWithAssets(['b']);
  const before = await usage();
  await expect(
    frames.createFrames(project.id, [
      { sourceAssetId: 'a', sourceRect: { x: 60, y: 0, width: 8, height: 8 } },
    ]),
  ).rejects.toThrow(/inside/);
  await expect(
    frames.createFrames(project.id, [
      { sourceAssetId: 'b', sourceRect: rect(0) },
    ]),
  ).rejects.toThrow(/not found/);
  const [frame] = await frames.createFrames(other.id, [
    { sourceAssetId: 'b', sourceRect: rect(0) },
  ]);
  await expect(
    frames.updateFrames(project.id, [{ id: frame!.id, sourceRect: rect(16) }]),
  ).rejects.toThrow(/not found/);
  await expect(
    frames.updateFrames(other.id, [
      { id: frame!.id, sourceRect: { x: 0, y: 0, width: 0.5, height: 1 } },
    ]),
  ).rejects.toThrow(/inside/);
  expect(await frames.listFrames(project.id)).toEqual([]);
  expect(await frames.listFrames(other.id)).toEqual([frame]);
  expect(await usage()).toBeGreaterThan(before);
  expect(await usage()).toBe(await accountedBytes());
});

it('keeps a dense 0..n-1 order across reorder and delete', async () => {
  const project = await projectWithAssets(['a']);
  const created = await frames.createFrames(
    project.id,
    [0, 16, 32, 48].map((x) => ({ sourceAssetId: 'a', sourceRect: rect(x) })),
  );
  const [a, b, c, d] = created.map((frame) => frame.id) as [
    string,
    string,
    string,
    string,
  ];
  const listed = async () =>
    (await frames.listFrames(project.id)).map(({ id, order }) => [id, order]);

  await frames.reorderFrames(project.id, [d, b, a, c]);
  expect(await listed()).toEqual([
    [d, 0],
    [b, 1],
    [a, 2],
    [c, 3],
  ]);

  await frames.deleteFrames(project.id, [b]);
  expect(await listed()).toEqual([
    [d, 0],
    [a, 1],
    [c, 2],
  ]);

  for (const stale of [
    [d, a],
    [d, a, a],
    [d, a, c, b],
  ])
    await expect(frames.reorderFrames(project.id, stale)).rejects.toThrow(
      /changed/,
    );
  expect(await listed()).toEqual([
    [d, 0],
    [a, 1],
    [c, 2],
  ]);
  expect(await usage()).toBe(await accountedBytes());
});

it('deletes frames of a deleted source asset and closes the order gaps', async () => {
  const project = await projectWithAssets(['a', 'b']);
  await frames.createFrames(project.id, [
    { sourceAssetId: 'a', sourceRect: rect(0) },
    { sourceAssetId: 'b', sourceRect: rect(0) },
    { sourceAssetId: 'a', sourceRect: rect(16) },
    { sourceAssetId: 'b', sourceRect: rect(16) },
  ]);
  expect(await frames.countFramesForAsset('a')).toBe(2);

  await projects.deleteSourceAsset(project.id, 'a', 'a.png');

  expect(await frames.countFramesForAsset('a')).toBe(0);
  const remaining = await frames.listFrames(project.id);
  expect(
    remaining.map(({ sourceAssetId, order, sourceRect }) => [
      sourceAssetId,
      order,
      sourceRect.x,
    ]),
  ).toEqual([
    ['b', 0, 0],
    ['b', 1, 16],
  ]);
  expect(await usage()).toBe(await accountedBytes());
});

it('duplicates frames onto the copied assets and deletes them with their project', async () => {
  const project = await projectWithAssets(['a', 'b']);
  const original = await frames.createFrames(project.id, [
    { sourceAssetId: 'b', sourceRect: rect(0) },
    {
      sourceAssetId: 'a',
      sourceRect: rect(16),
      edits: [{ type: 'rotate', quarterTurns: 1 }],
    },
  ]);

  const copy = await projects.duplicateProject(project.id, 'Copy');

  const copied = await frames.listFrames(copy.id);
  const copiedAssets = await projects.listSourceAssets(copy.id);
  const assetName = new Map(
    copiedAssets.map((asset) => [asset.id, asset.name]),
  );
  expect(copied).toHaveLength(2);
  for (const [index, frame] of copied.entries()) {
    const source = original[index]!;
    expect(frame.id).not.toBe(source.id);
    expect(frame.projectId).toBe(copy.id);
    expect(assetName.get(frame.sourceAssetId)).toBe(
      `${source.sourceAssetId}.png`,
    );
    expect(frame).toMatchObject({
      order: index,
      sourceRect: source.sourceRect,
      edits: source.edits,
      placement: source.placement,
    });
  }
  expect(await usage()).toBe(await accountedBytes());

  await projects.clearProjectData(copy.id);
  expect(await frames.listFrames(copy.id)).toEqual([]);
  expect(await frames.listFrames(project.id)).toEqual(original);
  expect(await usage()).toBe(await accountedBytes());
});

it('rolls back the whole frame operation when storage limits or quota fail', async () => {
  const project = await projectWithAssets(['a']);
  const [first] = await frames.createFrames(project.id, [
    { sourceAssetId: 'a', sourceRect: rect(0) },
  ]);
  const firstId = first!.id;
  const before = await usage();
  const saved = await frames.listFrames(project.id);
  const savedProject = await projects.getProject(project.id);

  const full = new FrameRepository(db, {
    estimate: async () => null,
    limitBytes: before,
  });
  await expect(
    full.createFrames(project.id, [
      { sourceAssetId: 'a', sourceRect: rect(16) },
      { sourceAssetId: 'a', sourceRect: rect(32) },
    ]),
  ).rejects.toThrow(/limit/i);
  await expect(
    full.updateFrames(project.id, [
      { id: firstId, edits: [{ type: 'flip', axis: 'vertical' }] },
    ]),
  ).rejects.toThrow(/limit/i);
  // Room for the copied project and asset (UUID replaces asset ID 'a'), not its frame.
  const assetBytes = (await db.assets.get('a'))!.bytes;
  await expect(
    new ProjectRepository(db, {
      estimate: async () => null,
      limitBytes: before + savedProject!.bytes + assetBytes + 40,
    }).duplicateProject(project.id, 'Copy'),
  ).rejects.toThrow(/limit/i);
  expect(await db.projects.count()).toBe(1);
  expect(await db.assets.count()).toBe(1);

  const fail = () => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError');
  };
  db.usage.hook('updating', fail);
  await expect(frames.deleteFrames(project.id, [firstId])).rejects.toThrow(
    /storage/i,
  );
  await expect(
    projects.deleteSourceAsset(project.id, 'a', 'a.png'),
  ).rejects.toThrow(/storage/i);
  db.usage.hook('updating').unsubscribe(fail);

  expect(await frames.listFrames(project.id)).toEqual(saved);
  expect(await projects.getProject(project.id)).toEqual(savedProject);
  expect(await usage()).toBe(before);
});
