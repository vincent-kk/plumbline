// filid:contract AC-shard-store-maintenance
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listFolder } from '../lib/files/listFolder';
import { readHostIdentity } from '../lib/files/readHostIdentity';
import { tempFileName } from '../lib/files/tempFileName';
import { decodeShardIndex } from '../lib/index/decodeShardIndex';
import { isTempStale } from '../lib/maintain/isTempStale';
import { createDiskCacheStore } from '../lib/store/createDiskCacheStore';
import type { DiskCacheStore, ShardLimits } from '../types/shardStore';
import { manualTimers } from './helpers/manualTimers';
import { storeFolder } from './helpers/storeFolder';

const DAY = 86_400_000;
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const text = (value: Uint8Array | undefined) =>
  value === undefined ? undefined : Buffer.from(value).toString();

describe('maintenance of the disk store', () => {
  let folder: ReturnType<typeof storeFolder>;
  const opened: DiskCacheStore[] = [];
  afterEach(() => {
    opened.splice(0).forEach((store) => store.close());
    folder.dispose();
  });
  /** A ready store with 300-byte shards whose limits the test can change. */
  const ready = async (
    limits: ShardLimits = { maxBytes: 1 << 30, maxIdleMs: 90 * DAY },
  ) => {
    const timers = manualTimers();
    const current = { ...limits };
    const store = createDiskCacheStore({
      folder: folder.folder,
      limits: () => current,
      defer: timers.defer,
      rollBytes: 300,
    });
    opened.push(store);
    timers.run(0);
    await store.ready;
    return { store, limits: current, timers };
  };
  const fill = async (store: DiskCacheStore, count: number, prefix = 'k') => {
    for (let n = 0; n < count; n++) {
      await store.put('blame', bytes(`${prefix}${n}`), Buffer.alloc(80, n));
    }
  };
  const folderBytes = () =>
    fs
      .readdirSync(folder.folder)
      .filter((n) => !n.startsWith('.tmp-'))
      .reduce(
        (sum, n) => sum + fs.statSync(path.join(folder.folder, n)).size,
        0,
      );

  it('evicts the oldest shards first until shards and index files fit the size limit', async () => {
    folder = storeFolder();
    const { store, limits } = await ready();
    await fill(store, 30);
    const before = listFolder(folder.folder).shards;
    limits.maxBytes = Math.floor(folderBytes() / 2);
    const report = await store.maintain();
    expect(report.evictedForSize).toEqual(
      before.slice(0, report.evictedForSize.length),
    );
    expect(report.evictedForSize.length).toBeGreaterThan(0);
    expect(folderBytes()).toBeLessThanOrEqual(limits.maxBytes);
    expect(listFolder(folder.folder).shards).toEqual(
      before.slice(report.evictedForSize.length),
    );
  });

  it('keeps the newest shard whatever the limit', async () => {
    folder = storeFolder();
    const { store, limits } = await ready();
    await fill(store, 20);
    const newest = listFolder(folder.folder).shards.at(-1);
    limits.maxBytes = 0;
    await store.maintain();
    expect(listFolder(folder.folder).shards).toEqual([newest]);
  });

  it('rescues an entry read this session from the shard it evicts, and leaves unread ones as misses', async () => {
    folder = storeFolder();
    const { store, limits } = await ready();
    await store.put('blame', bytes('read'), bytes('kept'));
    await store.put('blame', bytes('unread'), bytes('gone'));
    await fill(store, 20);
    expect(text(await store.get('blame', bytes('read')))).toBe('kept');
    limits.maxBytes = Math.floor(folderBytes() / 2);
    const report = await store.maintain();
    expect(report.evictedForSize[0]).toBe(0);
    expect(report.rescuedEntries).toBe(1);
    const fresh = (await ready()).store;
    expect([
      text(await fresh.get('blame', bytes('read'))),
      text(await fresh.get('blame', bytes('unread'))),
    ]).toEqual(['kept', undefined]);
  });

  it('does not bring back a value that a newer put of another instance replaced', async () => {
    folder = storeFolder();
    const { store, limits } = await ready();
    await store.put('blame', bytes('k'), bytes('older'));
    expect(text(await store.get('blame', bytes('k')))).toBe('older');
    await fill(store, 10);
    await (await ready()).store.put('blame', bytes('k'), bytes('newer'));
    limits.maxBytes = Math.floor(folderBytes() / 2);
    const report = await store.maintain();
    expect(report.evictedForSize[0]).toBe(0);
    expect(report.rescuedEntries).toBe(0);
    expect(text(await (await ready()).store.get('blame', bytes('k')))).toBe(
      'newer',
    );
  });

  it('rescues an entry again at a later eviction', async () => {
    folder = storeFolder();
    const { store, limits } = await ready();
    await store.put('blame', bytes('read'), bytes('kept'));
    await fill(store, 15);
    await store.get('blame', bytes('read'));
    limits.maxBytes = Math.floor(folderBytes() / 2);
    await store.maintain();
    await fill(store, 30, 'more');
    limits.maxBytes = Math.floor(folderBytes() / 3);
    expect((await store.maintain()).evictedForSize.length).toBeGreaterThan(0);
    expect(text(await (await ready()).store.get('blame', bytes('read')))).toBe(
      'kept',
    );
  });

  it('evicts closed shards unused for longer than the idle limit, and keeps those read this session', async () => {
    folder = storeFolder();
    const { store } = await ready();
    await store.put('blame', bytes('in0'), Buffer.alloc(290));
    await store.put('blame', bytes('in1'), Buffer.alloc(290));
    await store.put('blame', bytes('in2'), Buffer.alloc(290));
    await store.put('blame', bytes('in3'), Buffer.alloc(290));
    expect(listFolder(folder.folder).shards).toEqual([0, 1, 2, 3]);
    const ago = (days: number) => new Date(Date.now() - days * DAY);
    fs.utimesSync(folder.shardPath(0), ago(91), ago(91));
    fs.utimesSync(folder.shardPath(1), ago(89), ago(89));
    fs.utimesSync(folder.shardPath(2), ago(91), ago(91));
    await store.get('blame', bytes('in2'));
    const report = await store.maintain();
    expect(report.evictedIdle).toEqual([0]);
    expect(listFolder(folder.folder).shards).toEqual([1, 2, 3]);
    expect(Date.now() - fs.statSync(folder.shardPath(2)).mtimeMs).toBeLessThan(
      DAY,
    );
  });

  it('deletes nothing during get and put, however far over the limit', async () => {
    folder = storeFolder();
    const { store } = await ready({ maxBytes: 0, maxIdleMs: 0 });
    const seen = new Set<string>();
    for (let n = 0; n < 40; n++) {
      await store.put('blame', bytes(`k${n}`), Buffer.alloc(80, n));
      await store.get('blame', bytes(`k${n % 7}`));
      fs.readdirSync(folder.folder)
        .filter((name) => !name.startsWith('.tmp-'))
        .forEach((name) => seen.add(name));
      expect(
        [...seen].filter(
          (name) => !fs.existsSync(path.join(folder.folder, name)),
        ),
      ).toEqual([]);
    }
    expect(listFolder(folder.folder).shards.length).toBeGreaterThan(5);
  });

  it('decides which temporary files are left by a gone owner', () => {
    const self = { host: 'aaaaaaaa', boot: '1700000000' };
    const alive = (pid: number) => pid === 1;
    const minutes = (n: number) => n * 60_000;
    const cases: Array<[string, Parameters<typeof isTempStale>[0], boolean]> = [
      [
        'a dead owner, 11 minutes old',
        { host: 'aaaaaaaa', boot: '1700000000', pid: 2, ageMs: minutes(11) },
        true,
      ],
      [
        'a dead owner, 9 minutes old',
        { host: 'aaaaaaaa', boot: '1700000000', pid: 2, ageMs: minutes(9) },
        false,
      ],
      [
        'a live owner, 11 minutes old',
        { host: 'aaaaaaaa', boot: '1700000000', pid: 1, ageMs: minutes(11) },
        false,
      ],
      [
        'a live owner, 25 hours old',
        {
          host: 'aaaaaaaa',
          boot: '1700000000',
          pid: 1,
          ageMs: minutes(25 * 60),
        },
        true,
      ],
      [
        'another boot, 11 minutes old',
        { host: 'aaaaaaaa', boot: '1600000000', pid: 1, ageMs: minutes(11) },
        true,
      ],
      [
        'a boot 2 seconds off, live owner',
        { host: 'aaaaaaaa', boot: '1700000002', pid: 1, ageMs: minutes(11) },
        false,
      ],
      [
        'another host, 11 minutes old',
        { host: 'bbbbbbbb', boot: '1700000000', pid: 2, ageMs: minutes(11) },
        false,
      ],
      [
        'another host, 25 hours old',
        {
          host: 'bbbbbbbb',
          boot: '1700000000',
          pid: 2,
          ageMs: minutes(25 * 60),
        },
        true,
      ],
    ];
    for (const [label, temp, stale] of cases) {
      expect(isTempStale(temp, self, alive), label).toBe(stale);
    }
  });

  it('deletes the temporary files a gone owner left and keeps fresh ones', async () => {
    folder = storeFolder();
    const { store } = await ready();
    const identity = readHostIdentity();
    const old = tempFileName(identity, 2 ** 22 + 12_345);
    const fresh = tempFileName(identity, 2 ** 22 + 12_346);
    for (const name of [old, fresh]) {
      fs.writeFileSync(path.join(folder.folder, name), 'x');
    }
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60_000);
    fs.utimesSync(
      path.join(folder.folder, old),
      elevenMinutesAgo,
      elevenMinutesAgo,
    );
    expect((await store.maintain()).tempsRemoved).toBe(1);
    expect(listFolder(folder.folder).temps).toEqual([fresh]);
  });

  it('writes missing index files of closed shards and deletes index files without a shard', async () => {
    folder = storeFolder();
    const { store } = await ready();
    await fill(store, 12);
    const shards = listFolder(folder.folder).shards;
    fs.writeFileSync(path.join(folder.folder, '0000000999.index'), 'stale');
    const report = await store.maintain();
    expect(report.indexFilesWritten).toBe(shards.length - 1);
    expect(listFolder(folder.folder).indexes).toEqual(shards.slice(0, -1));
  });

  it('empties the store and numbers shards from 0 again once the last number is reached', async () => {
    folder = storeFolder();
    folder.writeShard(0xffffffff, Buffer.alloc(270));
    const { store } = await ready();
    await store.put('blame', bytes('k'), bytes('lost'));
    expect(await store.get('blame', bytes('k'))).toBeUndefined();
    expect((await store.maintain()).restarted).toBe(true);
    expect(listFolder(folder.folder).shards).toEqual([]);
    await store.put('blame', bytes('k'), bytes('again'));
    expect(listFolder(folder.folder).shards).toEqual([0]);
    expect(text(await store.get('blame', bytes('k')))).toBe('again');
  });

  it('runs a pass 10 seconds after ready, 5 seconds after creating a shard, and every 6 hours', async () => {
    folder = storeFolder();
    const { store, timers } = await ready();
    expect(timers.pending().sort((a, b) => a - b)).toEqual([
      10_000,
      6 * 3_600_000,
    ]);
    timers.run(0);
    await fill(store, 6);
    expect(timers.pending()).toContain(5_000);
  });

  it('writes again an index file that fails its check', async () => {
    folder = storeFolder();
    const { store } = await ready();
    await fill(store, 12);
    await store.maintain();
    const damaged = path.join(folder.folder, '0000000000.index');
    fs.writeFileSync(damaged, 'not an index file');
    const report = await store.maintain();
    expect(report.indexFilesWritten).toBe(1);
    const salt = fs.readFileSync(folder.shardPath(0)).subarray(8, 16);
    expect(decodeShardIndex(fs.readFileSync(damaged))?.salt).toEqual(salt);
  });
});
