// filid:contract AC-shard-store-store
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { needs } from '#tools/__tests__/helpers/needs';
import { createDiskCacheStore } from '../lib/store/createDiskCacheStore';
import type { DiskCacheStore } from '../types/shardStore';
import { manualTimers } from './helpers/manualTimers';
import { storeFolder } from './helpers/storeFolder';

const LIMITS = { maxBytes: 512 * 1024 * 1024, maxIdleMs: 90 * 86_400_000 };
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const text = (value: Uint8Array | undefined) =>
  value === undefined ? undefined : Buffer.from(value).toString();

describe('the disk cache store', () => {
  let folder: ReturnType<typeof storeFolder>;
  const opened: DiskCacheStore[] = [];
  afterEach(() => {
    opened.splice(0).forEach((store) => store.close());
    folder.dispose();
  });
  /** A store over the test folder; `start` runs its index load when the test is ready. */
  const open = (rollBytes?: number) => {
    const timers = manualTimers();
    const store = createDiskCacheStore({
      folder: folder.folder,
      limits: () => LIMITS,
      defer: timers.defer,
      rollBytes,
    });
    opened.push(store);
    return { store, timers, start: async () => (timers.run(0), store.ready) };
  };
  const ready = async (rollBytes?: number) => {
    const made = open(rollBytes);
    await made.start();
    return made.store;
  };

  it('keeps namespaces apart, compares keys as bytes, lets the later put win and copies values', async () => {
    folder = storeFolder();
    const store = await ready();
    const value = bytes('one');
    await store.put('blame', bytes('k'), value);
    value[0] = 0x78;
    await store.put('pr', bytes('k'), bytes('other'));
    await store.put('blame', bytes('k2'), bytes('first'));
    await store.put('blame', bytes('k2'), bytes('second'));
    const read = await store.get('blame', bytes('k'));
    read![0] = 0x79;
    expect([
      text(await store.get('blame', bytes('k'))),
      text(await store.get('pr', bytes('k'))),
      text(await store.get('blame', bytes('k2'))),
      text(await store.get('blame', bytes('K'))),
    ]).toEqual(['one', 'other', 'second', undefined]);
  });

  it('counts entries and value bytes from its index', async () => {
    folder = storeFolder();
    const store = await ready();
    await store.put('blame', bytes('a'), bytes('1234'));
    await store.put('blame', bytes('a'), bytes('12'));
    await store.put('blame', bytes('b'), bytes('123'));
    expect(await store.stats()).toEqual({ entries: 2, bytes: 5 });
  });

  it('reads what an earlier instance wrote', async () => {
    folder = storeFolder();
    const first = await ready();
    await first.put('blame', bytes('k'), bytes('kept'));
    first.close();
    expect(text(await (await ready()).get('blame', bytes('k')))).toBe('kept');
  });

  it('answers a lookup before its index is ready as a miss, without waiting', async () => {
    folder = storeFolder();
    await (await ready()).put('blame', bytes('k'), bytes('kept'));
    const { store, start } = open();
    const early = await Promise.race([
      store.get('blame', bytes('k')).then(text),
      new Promise((resolve) => setTimeout(() => resolve('waited'), 50)),
    ]);
    expect(early).toBeUndefined();
    const report = await start();
    expect([report.shards, report.entries]).toEqual([1, 1]);
    expect(text(await store.get('blame', bytes('k')))).toBe('kept');
  });

  it('finds a put made before its index was ready, once it is', async () => {
    folder = storeFolder();
    const { store, start } = open();
    await store.put('blame', bytes('k'), bytes('early'));
    await start();
    expect(text(await store.get('blame', bytes('k')))).toBe('early');
  });

  it('finds what another ready instance wrote later', async () => {
    folder = storeFolder();
    const reader = await ready();
    const writer = await ready();
    expect(await reader.get('blame', bytes('k'))).toBeUndefined();
    await writer.put('blame', bytes('k'), bytes('fresh'));
    expect(text(await reader.get('blame', bytes('k')))).toBe('fresh');
  });

  it('follows another instance over several new shards and keeps its own newest value', async () => {
    folder = storeFolder();
    const mine = await ready(300);
    const theirs = await ready(300);
    await mine.put('blame', bytes('own'), bytes('first'));
    for (let n = 0; n < 30; n++) {
      await theirs.put('blame', bytes(`k${n}`), Buffer.alloc(60, n));
    }
    await mine.put('blame', bytes('own'), bytes('second'));
    expect(text(await mine.get('blame', bytes('own')))).toBe('second');
    const shards = fs
      .readdirSync(folder.folder)
      .filter((name) => name.endsWith('.shard'));
    expect(shards.length).toBeGreaterThan(3);
    for (let n = 0; n < 30; n++) {
      expect(Buffer.from((await mine.get('blame', bytes(`k${n}`)))!)).toEqual(
        Buffer.alloc(60, n),
      );
    }
  });

  it('writes again after its folder was emptied', async () => {
    folder = storeFolder();
    const store = await ready();
    await store.put('blame', bytes('old'), bytes('old'));
    for (const name of fs.readdirSync(folder.folder)) {
      fs.rmSync(path.join(folder.folder, name));
    }
    await store.put('blame', bytes('new'), bytes('new'));
    expect(text(await store.get('blame', bytes('new')))).toBe('new');
    expect(text(await (await ready()).get('blame', bytes('new')))).toBe('new');
  });

  it('misses on a damaged record and never throws when the folder is gone', async () => {
    folder = storeFolder();
    await (await ready()).put('blame', bytes('k'), bytes('value'));
    const shard = folder.shardPath(0);
    const damaged = fs.readFileSync(shard);
    damaged[damaged.length - 1] ^= 1;
    const store = await ready();
    fs.writeFileSync(shard, damaged);
    expect(await store.get('blame', bytes('k'))).toBeUndefined();
    fs.rmSync(folder.folder, { recursive: true });
    await expect(
      store.put('blame', bytes('x'), bytes('y')),
    ).resolves.toBeUndefined();
    // The folder is made again, as after a program that tidies up.
    expect(text(await store.get('blame', bytes('x')))).toBe('y');
  });

  needs('fileModes').it('makes its folder for its user alone', async () => {
    folder = storeFolder();
    const store = await ready();
    fs.rmSync(folder.folder, { recursive: true });
    await store.put('blame', bytes('x'), bytes('y'));
    expect(fs.statSync(folder.folder).mode & 0o777).toBe(0o700);
  });

  it('says once that nothing can be written, and when a pass fails', async () => {
    folder = storeFolder();
    const lines: string[] = [];
    const timers = manualTimers();
    const store = createDiskCacheStore({
      folder: folder.folder,
      limits: () => {
        throw new TypeError('/home/me');
      },
      defer: timers.defer,
      log: (line) => lines.push(line),
    });
    opened.push(store);
    timers.run(0);
    await store.ready;
    lines.length = 0;
    // A file is in the place of the folder.
    fs.rmSync(folder.folder, { recursive: true });
    fs.writeFileSync(folder.folder, '');
    await store.put('blame', bytes('a'), bytes('1'));
    await store.put('blame', bytes('b'), bytes('1'));
    await store.put('blame', bytes('c'), new Uint8Array((4 << 20) + 1));
    expect(lines).toEqual(['cache write failed (EEXIST)']);
    lines.length = 0;
    timers.run(60_000);
    await new Promise((done) => setTimeout(done, 5));
    expect(lines).toEqual(['cache maintenance failed (TypeError)']);
  });

  it('settles ready and leaves no task or file behind once closed', async () => {
    folder = storeFolder();
    const before = open();
    before.store.close();
    expect(await before.store.ready).toMatchObject({ entries: 0 });
    expect(before.timers.pending()).toEqual([]);
    const lines: string[] = [];
    const timers = manualTimers();
    const during = createDiskCacheStore({
      folder: folder.folder,
      limits: () => LIMITS,
      defer: timers.defer,
      log: (line) => lines.push(line),
    });
    timers.run(0);
    during.close();
    await during.ready;
    timers.run(Number.MAX_SAFE_INTEGER);
    await during.put('blame', bytes('k'), bytes('after close'));
    expect(await during.get('blame', bytes('k'))).toBeUndefined();
    expect(
      lines.filter((line) => line.startsWith('cache maintenance')),
    ).toEqual([]);
    expect(fs.readdirSync(folder.folder)).toEqual([]);
  });
});
