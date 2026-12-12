// @vitest-environment node
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { StorageDatabase } from '../../infrastructure/database/storage-database';
import {
  FrameConflictError,
  FrameRepository,
} from '../../infrastructure/repositories/frame-repository';
import { ProjectRepository } from '../../infrastructure/repositories/project-repository';
import { createFrameEditing } from './frame-commands';

let db: StorageDatabase;
let frames: FrameRepository;
let projectId: string;

beforeEach(async () => {
  db = new StorageDatabase('mindsprite-commands-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const projects = new ProjectRepository(db, { estimate: async () => null });
  frames = new FrameRepository(db, { estimate: async () => null });
  projectId = (await projects.createProject('Sheet')).id;
  await projects.addSourceAsset({
    id: 'sheet',
    projectId,
    name: 'sheet.png',
    blob: new Blob(['pixels'], { type: 'image/png' }),
    width: 64,
    height: 16,
  });
});
afterEach(async () => {
  await db.delete();
});

const rect = (x: number) => ({ x, y: 0, width: 16, height: 16 });
const input = (x: number) => ({ sourceAssetId: 'sheet', sourceRect: rect(x) });
const stored = async () =>
  (await frames.listFrames(projectId)).map(({ id, order, sourceRect }) => ({
    id,
    order,
    x: sourceRect.x,
  }));
const usage = async () => (await db.usage.get('total'))?.bytes ?? 0;
async function accountedBytes() {
  let sum = 0;
  for (const table of [db.projects, db.assets, db.frames])
    await table.each((row: { bytes: number }) => {
      sum += row.bytes;
    });
  return sum;
}

it('undoes and redoes create, delete and reorder with dense order', async () => {
  const { history, commands } = createFrameEditing(projectId, frames);
  const [a, b, c] = (
    await commands.create([input(0), input(16), input(32)])
  ).map((frame) => frame.id) as [string, string, string];
  const created = await stored();
  expect(created.map((frame) => frame.order)).toEqual([0, 1, 2]);

  await commands.remove([b]);
  expect(await stored()).toEqual([
    { id: a, order: 0, x: 0 },
    { id: c, order: 1, x: 32 },
  ]);
  await history.undo();
  expect(await stored()).toEqual(created);

  await commands.reorder([c, a, b]);
  expect((await stored()).map((frame) => frame.id)).toEqual([c, a, b]);
  await history.undo();
  expect(await stored()).toEqual(created);
  await history.redo();
  expect((await stored()).map((frame) => frame.id)).toEqual([c, a, b]);

  await history.undo();
  await history.undo();
  await history.undo();
  expect(await stored()).toEqual([]);
  await history.redo();
  expect(await stored()).toEqual(created);
  expect(await usage()).toBe(await accountedBytes());
});

it('groups commands into one undo step', async () => {
  const { history, commands } = createFrameEditing(projectId, frames);
  await commands.group('Slice sheet', async () => {
    const [frame] = await commands.create([input(0)]);
    await commands.update([{ id: frame!.id, sourceRect: rect(48) }]);
  });
  expect(history.getSnapshot().undoLabel).toBe('Slice sheet');
  expect((await stored()).map((frame) => frame.x)).toEqual([48]);
  await history.undo();
  expect(await stored()).toEqual([]);
  expect(history.getSnapshot().canUndo).toBe(false);
});

it('rejects an undo whose frames changed elsewhere and writes nothing', async () => {
  const { history, commands } = createFrameEditing(projectId, frames);
  const [first, second] = await commands.create([input(0), input(16)]);
  await commands.update([
    { id: first!.id, sourceRect: rect(32) },
    { id: second!.id, sourceRect: rect(48) },
  ]);
  await frames.updateFrames(projectId, [
    { id: second!.id, sourceRect: rect(0) },
  ]);
  const before = await stored();
  const bytes = await usage();

  await expect(history.undo()).rejects.toBeInstanceOf(FrameConflictError);
  expect(await stored()).toEqual(before);
  expect(await usage()).toBe(bytes);
  expect(history.getSnapshot().undoLabel).toBe('Edit frames');
});

it('rejects a create whose frame id already exists', async () => {
  const { commands } = createFrameEditing(projectId, frames);
  const [frame] = await commands.create([input(0)]);
  await expect(
    frames.applyFrameChanges(projectId, [
      { before: null, after: { ...frame!, order: 1 } },
    ]),
  ).rejects.toBeInstanceOf(FrameConflictError);
});

it('rejects changes that would leave a gap in order', async () => {
  const { commands } = createFrameEditing(projectId, frames);
  const [a, b] = await commands.create([input(0), input(16)]);
  const bytes = await usage();
  await expect(
    frames.applyFrameChanges(projectId, [
      { before: a!, after: { ...a!, sourceRect: rect(48) } },
      { before: b!, after: { ...b!, order: 5 } },
    ]),
  ).rejects.toThrow(/dense/);
  expect((await stored()).map((frame) => frame.x)).toEqual([0, 16]);
  expect(await usage()).toBe(bytes);
});
