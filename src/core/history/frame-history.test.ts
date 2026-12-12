// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Frame } from '../models/frame';
import {
  composeChanges,
  createFrameHistory,
  type FrameChange,
} from './frame-history';

function frame(id: string, x = 0): Frame {
  return {
    id,
    projectId: 'p',
    sourceAssetId: 'a',
    order: 0,
    sourceRect: { x, y: 0, width: 8, height: 8 },
    edits: [],
    placement: null,
    createdAt: 1,
  };
}

const create = (after: Frame): FrameChange => ({ before: null, after });
const update = (before: Frame, after: Frame): FrameChange => ({
  before,
  after,
});
const remove = (before: Frame): FrameChange => ({ before, after: null });

/** In-memory store that checks each diff against its current state, like a repository would. */
function fakeStore() {
  const frames = new Map<string, Frame>();
  const applied: (readonly FrameChange[])[] = [];
  let failNext = false;
  async function apply(changes: readonly FrameChange[]) {
    await Promise.resolve();
    if (failNext) {
      failNext = false;
      throw new Error('quota');
    }
    for (const { before, after } of changes) {
      const id = (after ?? before)!.id;
      expect(frames.get(id) ?? null).toEqual(before);
    }
    for (const { before, after } of changes) {
      if (after) frames.set(after.id, after);
      else frames.delete(before!.id);
    }
    applied.push(changes);
  }
  return {
    frames,
    applied,
    apply,
    failOnce: () => {
      failNext = true;
    },
    xs: () =>
      Object.fromEntries([...frames].map(([id, f]) => [id, f.sourceRect.x])),
  };
}

describe('composeChanges', () => {
  it('folds create→update into a create with the final record', () => {
    expect(
      composeChanges([
        create(frame('a', 1)),
        update(frame('a', 1), frame('a', 2)),
      ]),
    ).toEqual([create(frame('a', 2))]);
  });

  it('folds update→delete into a delete of the original record', () => {
    expect(
      composeChanges([
        update(frame('a', 1), frame('a', 2)),
        remove(frame('a', 2)),
      ]),
    ).toEqual([remove(frame('a', 1))]);
  });

  it('drops create→delete entirely and keeps other frames', () => {
    expect(
      composeChanges([
        create(frame('a')),
        create(frame('b')),
        remove(frame('a')),
      ]),
    ).toEqual([create(frame('b'))]);
  });
});

describe('createFrameHistory', () => {
  it('round-trips execute, undo and redo through the store', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });

    await history.execute('Add', [create(frame('a', 1))]);
    await history.execute('Move', [update(frame('a', 1), frame('a', 5))]);
    expect(store.xs()).toEqual({ a: 5 });
    expect(history.getSnapshot()).toMatchObject({
      undoLabel: 'Move',
      canRedo: false,
    });

    await history.undo();
    expect(store.xs()).toEqual({ a: 1 });
    expect(history.getSnapshot()).toMatchObject({
      undoLabel: 'Add',
      redoLabel: 'Move',
    });
    await history.undo();
    expect(store.xs()).toEqual({});
    expect(history.getSnapshot().canUndo).toBe(false);
    await expect(history.undo()).resolves.toBeNull();

    await history.redo();
    await history.redo();
    expect(store.xs()).toEqual({ a: 5 });
    expect(history.getSnapshot()).toMatchObject({
      canUndo: true,
      canRedo: false,
    });
  });

  it('undoes a group as one entry with composed changes', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    await history.execute('Keep', [create(frame('k'))]);

    history.beginGroup('Slice');
    await history.execute('a', [create(frame('a', 1))]);
    await history.execute('b', [create(frame('b'))]);
    await history.execute('move a', [update(frame('a', 1), frame('a', 2))]);
    await history.execute('drop b', [remove(frame('b'))]);
    await expect(history.undo()).rejects.toThrow('group is open');
    history.endGroup();

    expect(await history.undo()).toEqual([remove(frame('a', 2))]);
    expect(store.xs()).toEqual({ k: 0 });
    expect(history.getSnapshot().undoLabel).toBe('Keep');
    await history.redo();
    expect(store.xs()).toEqual({ k: 0, a: 2 });
  });

  it('collects un-awaited executes into the group they were called in', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    history.beginGroup('Batch');
    history.beginGroup('inner');
    void history.execute('a', [create(frame('a'))]);
    history.endGroup();
    void history.execute('b', [create(frame('b'))]);
    history.endGroup();
    await history.undo();
    expect(store.xs()).toEqual({});
    expect(history.getSnapshot()).toMatchObject({
      canUndo: false,
      redoLabel: 'Batch',
    });
  });

  it('records nothing for a group whose changes cancel out and keeps redo', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    await history.execute('Add', [create(frame('a'))]);
    await history.undo();
    history.beginGroup('Noop');
    void history.execute('t', [create(frame('t'))]);
    void history.execute('t', [remove(frame('t'))]);
    history.endGroup();
    await history.redo();
    expect(store.xs()).toEqual({ a: 0 });
    expect(history.getSnapshot().undoLabel).toBe('Add');
  });

  it('invalidates redo when a new change is executed', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    await history.execute('A', [create(frame('a'))]);
    await history.undo();
    await history.execute('B', [create(frame('b'))]);
    expect(history.getSnapshot()).toMatchObject({
      canRedo: false,
      redoLabel: null,
    });
    await expect(history.redo()).resolves.toBeNull();
    expect(store.xs()).toEqual({ b: 0 });
  });

  it('keeps only the newest 50 entries', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    for (let i = 0; i < 51; i++) {
      await history.execute(`add ${i}`, [create(frame(`f${i}`))]);
    }
    let undone = 0;
    while (await history.undo()) undone++;
    expect(undone).toBe(50);
    expect(store.xs()).toEqual({ f0: 0 });
  });

  it('leaves the stack and store unchanged when apply rejects', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    await history.execute('A', [create(frame('a'))]);

    store.failOnce();
    await expect(history.execute('B', [create(frame('b'))])).rejects.toThrow(
      'quota',
    );
    store.failOnce();
    await expect(history.undo()).rejects.toThrow('quota');
    expect(store.xs()).toEqual({ a: 0 });
    expect(history.getSnapshot()).toMatchObject({
      undoLabel: 'A',
      canRedo: false,
      pending: false,
    });

    await history.undo();
    store.failOnce();
    await expect(history.redo()).rejects.toThrow('quota');
    expect(store.xs()).toEqual({});
    expect(history.getSnapshot()).toMatchObject({
      canUndo: false,
      redoLabel: 'A',
    });
  });

  it('serializes concurrent undo and redo calls in call order', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    await history.execute('A', [create(frame('a', 1))]);
    await history.execute('B', [update(frame('a', 1), frame('a', 2))]);
    await history.execute('C', [update(frame('a', 2), frame('a', 3))]);

    store.failOnce();
    const results = await Promise.allSettled([
      history.undo(),
      history.undo(),
      history.undo(),
      history.redo(),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'rejected',
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ]);
    expect(store.xs()).toEqual({ a: 2 });
    expect(history.getSnapshot()).toMatchObject({
      undoLabel: 'B',
      redoLabel: 'C',
      pending: false,
    });
  });

  it('notifies subscribers with a stable snapshot between changes', async () => {
    const store = fakeStore();
    const history = createFrameHistory({ apply: store.apply });
    const seen: boolean[] = [];
    const unsubscribe = history.subscribe(() =>
      seen.push(history.getSnapshot().pending),
    );
    expect(history.getSnapshot()).toBe(history.getSnapshot());

    const done = history.execute('A', [create(frame('a'))]);
    expect(history.getSnapshot().pending).toBe(true);
    await done;
    expect(seen).toEqual([true, false]);
    unsubscribe();
    await history.undo();
    expect(seen).toHaveLength(2);
  });
});
