export interface ByteLruOptions<V> {
  maxBytes: number;
  sizeOf(value: V): number;
  /** Called once for each value the cache drops: evicted, replaced, or cleared. */
  dispose(value: V): void;
}

/**
 * Least-recently-used cache bounded by total bytes. The cache owns its
 * values: callers borrow them and must not keep them past their next use, as
 * eviction disposes them. The newest entry stays even when it alone exceeds
 * `maxBytes`, so a just-rendered value is always returned usable.
 */
export function createByteLru<V>({
  maxBytes,
  sizeOf,
  dispose,
}: ByteLruOptions<V>) {
  const entries = new Map<string, { value: V; bytes: number }>();
  let bytes = 0;

  function remove(key: string): void {
    const entry = entries.get(key);
    if (!entry) return;
    entries.delete(key);
    bytes -= entry.bytes;
    dispose(entry.value);
  }

  return {
    get(key: string): V | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key: string, value: V): void {
      const existing = entries.get(key);
      if (existing) {
        entries.delete(key);
        bytes -= existing.bytes;
        if (existing.value !== value) dispose(existing.value);
      }
      const size = sizeOf(value);
      entries.set(key, { value, bytes: size });
      bytes += size;
      for (const oldest of entries.keys()) {
        if (bytes <= maxBytes || oldest === key) break;
        remove(oldest);
      }
    },
    clear(): void {
      for (const key of [...entries.keys()]) remove(key);
    },
    get bytes() {
      return bytes;
    },
  };
}
