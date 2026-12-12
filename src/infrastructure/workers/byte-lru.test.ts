import { describe, expect, it } from 'vitest';
import { createByteLru } from './byte-lru';

function cache(maxBytes: number) {
  const disposed: string[] = [];
  const lru = createByteLru<{ name: string; bytes: number }>({
    maxBytes,
    sizeOf: (value) => value.bytes,
    dispose: (value) => disposed.push(value.name),
  });
  return { lru, disposed };
}

describe('byte LRU', () => {
  it('evicts least recently used values past the byte limit and disposes them', () => {
    const { lru, disposed } = cache(100);
    lru.set('a', { name: 'a', bytes: 40 });
    lru.set('b', { name: 'b', bytes: 40 });
    lru.get('a');
    lru.set('c', { name: 'c', bytes: 40 });

    expect(disposed).toEqual(['b']);
    expect(lru.get('b')).toBeUndefined();
    expect(lru.get('a')?.name).toBe('a');
    expect(lru.bytes).toBe(80);
  });

  it('disposes a replaced value but not a re-set identical one', () => {
    const { lru, disposed } = cache(100);
    const a = { name: 'a1', bytes: 10 };
    lru.set('a', a);
    lru.set('a', a);
    lru.set('a', { name: 'a2', bytes: 10 });

    expect(disposed).toEqual(['a1']);
    expect(lru.bytes).toBe(10);
  });

  it('keeps the newest value even when it alone exceeds the limit', () => {
    const { lru, disposed } = cache(100);
    lru.set('a', { name: 'a', bytes: 10 });
    lru.set('big', { name: 'big', bytes: 500 });

    expect(disposed).toEqual(['a']);
    expect(lru.get('big')?.name).toBe('big');
  });

  it('clear disposes everything', () => {
    const { lru, disposed } = cache(100);
    lru.set('a', { name: 'a', bytes: 10 });
    lru.set('b', { name: 'b', bytes: 10 });
    lru.clear();

    expect(disposed).toEqual(['a', 'b']);
    expect(lru.bytes).toBe(0);
  });
});
