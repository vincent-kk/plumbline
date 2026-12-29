// filid:contract AC-cache-store-memory
import { describe, expect, it } from 'vitest';
import { createMemoryCacheStore } from '../lib/memory/createMemoryCacheStore';

const bytes = (...values: number[]) => Uint8Array.from(values);

describe('createMemoryCacheStore', () => {
  it('returns what was put under the same namespace and key bytes', async () => {
    const store = createMemoryCacheStore();
    await store.put('blame', bytes(1, 2, 3), bytes(9, 8));
    expect(await store.get('blame', bytes(1, 2, 3))).toEqual(bytes(9, 8));
    expect(await store.get('blame', bytes(1, 2))).toBeUndefined();
  });

  it('keeps namespaces apart', async () => {
    const store = createMemoryCacheStore();
    await store.put('blame', bytes(1), bytes(1));
    expect(await store.get('pr', bytes(1))).toBeUndefined();
  });

  it('lets a later put of the same key win, like the newest record on disk', async () => {
    const store = createMemoryCacheStore();
    await store.put('blame', bytes(1), bytes(1));
    await store.put('blame', bytes(1), bytes(2, 2));
    expect(await store.get('blame', bytes(1))).toEqual(bytes(2, 2));
  });

  it('copies values, so a caller that changes its buffer changes nothing stored', async () => {
    const store = createMemoryCacheStore();
    const value = bytes(5, 5);
    await store.put('blame', bytes(1), value);
    value[0] = 0;
    const read = await store.get('blame', bytes(1));
    expect(read).toEqual(bytes(5, 5));
    read![1] = 0;
    expect(await store.get('blame', bytes(1))).toEqual(bytes(5, 5));
  });

  it('counts entries and stored bytes', async () => {
    const store = createMemoryCacheStore();
    await store.put('blame', bytes(1), bytes(1, 2, 3));
    await store.put('pr', bytes(1), bytes(4));
    await store.put('blame', bytes(1), bytes(7));
    expect(await store.stats()).toEqual({ entries: 2, bytes: 2 });
  });

  it('keeps what was looked for a moment ago, and lets go of what nobody asked for', async () => {
    const store = createMemoryCacheStore(10);
    for (const key of [1, 2]) {
      await store.put('blame', bytes(key), bytes(key, key, key, key));
    }
    await store.get('blame', bytes(1));
    await store.put('blame', bytes(3), bytes(3, 3, 3, 3));
    expect(await store.get('blame', bytes(1))).toHaveLength(4);
    expect(await store.get('blame', bytes(2))).toBeUndefined();
  });

  it('lets the oldest go once it holds more than its limit', async () => {
    const store = createMemoryCacheStore(10);
    await store.put('blame', bytes(1), bytes(1, 1, 1, 1));
    await store.put('blame', bytes(2), bytes(2, 2, 2, 2));
    // Put once more, so it is no longer the oldest, and counts once.
    await store.put('blame', bytes(1), bytes(1, 1, 1, 1));
    await store.put('blame', bytes(3), bytes(3, 3));
    expect(await store.stats()).toEqual({ entries: 3, bytes: 10 });
    await store.put('blame', bytes(4), bytes(4));
    const held = await Promise.all(
      [1, 2, 3, 4].map((key) => store.get('blame', bytes(key))),
    );
    expect(held.map((value) => value?.length)).toEqual([4, undefined, 2, 1]);
    expect(await store.stats()).toEqual({ entries: 3, bytes: 7 });
    await store.put('blame', bytes(5), new Uint8Array(11));
    expect(await store.stats()).toEqual({ entries: 0, bytes: 0 });
  });
});
