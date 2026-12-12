import { describe, expect, it } from 'vitest';
import {
  EMPTY_SELECTION,
  gestureFromEvent,
  pruneSelection,
  selectFrame,
  type FrameSelection,
  type SelectGesture,
} from './frame-selection';

const order = ['a', 'b', 'c', 'd', 'e'];

function run(steps: [string, SelectGesture][]): FrameSelection {
  return steps.reduce(
    (selection, [id, gesture]) => selectFrame(selection, order, id, gesture),
    EMPTY_SELECTION,
  );
}

const ids = (selection: FrameSelection) => [...selection.ids].sort();

describe('selectFrame', () => {
  it('click replaces the selection with one active frame', () => {
    const selection = run([
      ['a', 'replace'],
      ['c', 'toggle'],
      ['d', 'replace'],
    ]);
    expect(ids(selection)).toEqual(['d']);
    expect(selection.activeId).toBe('d');
  });

  it('Shift-click selects the range from the anchor in frame order', () => {
    const selection = run([
      ['d', 'replace'],
      ['b', 'range'],
    ]);
    expect(ids(selection)).toEqual(['b', 'c', 'd']);
    expect(selection.activeId).toBe('b');
    const shrunk = selectFrame(selection, order, 'e', 'range');
    expect(ids(shrunk)).toEqual(['d', 'e']);
  });

  it('Cmd-click toggles one frame and moves the anchor', () => {
    const selection = run([
      ['a', 'replace'],
      ['c', 'toggle'],
      ['e', 'range'],
    ]);
    expect(ids(selection)).toEqual(['c', 'd', 'e']);
    const removed = run([
      ['a', 'replace'],
      ['c', 'toggle'],
      ['c', 'toggle'],
    ]);
    expect(ids(removed)).toEqual(['a']);
    expect(removed.activeId).toBe('a');
  });

  it('Shift+Cmd-click adds a range to the existing selection', () => {
    const selection = run([
      ['a', 'replace'],
      ['c', 'toggle'],
      ['e', 'add-range'],
    ]);
    expect(ids(selection)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('removing the active frame activates the first remaining frame', () => {
    const selection = run([
      ['b', 'replace'],
      ['d', 'toggle'],
      ['d', 'toggle'],
    ]);
    expect(selection.activeId).toBe('b');
    const empty = selectFrame(selection, order, 'b', 'toggle');
    expect(ids(empty)).toEqual([]);
    expect(empty.activeId).toBeNull();
  });

  it('ignores ids that are not frames', () => {
    const selection = run([['a', 'replace']]);
    expect(selectFrame(selection, order, 'zz', 'replace')).toBe(selection);
  });
});

describe('pruneSelection', () => {
  it('drops deleted frames and keeps the active one when it survives', () => {
    const selection = run([
      ['b', 'replace'],
      ['d', 'range'],
    ]);
    const pruned = pruneSelection(selection, ['a', 'd', 'e']);
    expect(ids(pruned)).toEqual(['d']);
    expect(pruned.activeId).toBe('d');
    expect(pruned.anchorId).toBeNull();
  });

  it('a Shift-click after the anchor was deleted starts a new selection', () => {
    const selection = run([['b', 'replace']]);
    const next = selectFrame(selection, ['a', 'c', 'd'], 'd', 'range');
    expect(ids(next)).toEqual(['d']);
    expect(next.anchorId).toBe('d');
  });

  it('returns the same object when nothing changed', () => {
    const selection = run([['b', 'replace']]);
    expect(pruneSelection(selection, order)).toBe(selection);
  });
});

it('maps modifier keys to gestures', () => {
  const keys = { shiftKey: false, metaKey: false, ctrlKey: false };
  expect(gestureFromEvent(keys)).toBe('replace');
  expect(gestureFromEvent({ ...keys, metaKey: true })).toBe('toggle');
  expect(gestureFromEvent({ ...keys, ctrlKey: true })).toBe('toggle');
  expect(gestureFromEvent({ ...keys, shiftKey: true })).toBe('range');
  expect(gestureFromEvent({ ...keys, shiftKey: true, metaKey: true })).toBe(
    'add-range',
  );
});
