// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { moveId, orderWithCopies } from './frame-order';

describe('moveId', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('moves an item forward to the target position', () => {
    expect(moveId(ids, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
  });

  it('moves an item backward to the target position', () => {
    expect(moveId(ids, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('moves to either end', () => {
    expect(moveId(ids, 'b', 'd')).toEqual(['a', 'c', 'd', 'b']);
    expect(moveId(ids, 'c', 'a')).toEqual(['c', 'a', 'b', 'd']);
  });

  it('returns null for a no-op or an unknown id', () => {
    expect(moveId(ids, 'b', 'b')).toBeNull();
    expect(moveId(ids, 'x', 'b')).toBeNull();
    expect(moveId(ids, 'b', 'x')).toBeNull();
  });

  it('leaves the input untouched', () => {
    moveId(ids, 'a', 'd');
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('orderWithCopies', () => {
  it('places each copy right after its original', () => {
    const appended = ['a', 'b', 'c', 'd', 'b2', 'd2'];
    const copies = new Map([
      ['b', 'b2'],
      ['d', 'd2'],
    ]);
    expect(orderWithCopies(appended, copies)).toEqual([
      'a',
      'b',
      'b2',
      'c',
      'd',
      'd2',
    ]);
  });

  it('follows the originals order, not the copy creation order', () => {
    const appended = ['a', 'b', 'c', 'c2', 'a2'];
    const copies = new Map([
      ['c', 'c2'],
      ['a', 'a2'],
    ]);
    expect(orderWithCopies(appended, copies)).toEqual([
      'a',
      'a2',
      'b',
      'c',
      'c2',
    ]);
  });

  it('keeps every id exactly once', () => {
    const appended = ['a', 'b', 'a2', 'b2'];
    const result = orderWithCopies(
      appended,
      new Map([
        ['a', 'a2'],
        ['b', 'b2'],
      ]),
    );
    expect([...result].sort()).toEqual([...appended].sort());
  });
});
