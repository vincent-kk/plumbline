// filid:contract AC-shard-store-append
import * as fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { needs } from '#tools/__tests__/helpers/needs';
import { createAppender } from '../lib/append/createAppender';
import { createShard } from '../lib/files/createShard';
import { openShardForAppend } from '../lib/files/openShardForAppend';
import { decodeShardHeader } from '../lib/format/decodeShardHeader';
import { scanRecords } from '../lib/scan/scanRecords';
import { slotOf, storeFolder } from './helpers/storeFolder';

const scanShard = (file: string) => {
  const bytes = fs.readFileSync(file);
  const header = decodeShardHeader(bytes)!;
  return scanRecords(bytes.subarray(16), header.salt, 16);
};

describe('appending records', () => {
  let store: ReturnType<typeof storeFolder>;
  afterEach(() => store.dispose());
  const appender = (rollBytes = 1 << 20) => {
    const rolls: Array<{ created: boolean }> = [];
    const made = createAppender({
      folder: store.folder,
      rollBytes,
      tempName: store.tempName,
      onRoll: ({ created }) => rolls.push({ created }),
    });
    return { made, rolls };
  };

  it('writes each record with one write that a scan reads back in order', () => {
    store = storeFolder();
    const { made, rolls } = appender();
    const results = [1, 2, 1].map((n) =>
      made.append(slotOf(n), Buffer.from(`value ${n}`)),
    );
    expect(results).toEqual([{ shard: 0 }, { shard: 0 }, { shard: 0 }]);
    const scan = scanShard(store.shardPath(0));
    expect(scan.entries.map((e) => [e.slot, e.offset, e.length])).toEqual([
      [slotOf(1).toString('hex'), 16, 23],
      [slotOf(2).toString('hex'), 51, 23],
      [slotOf(1).toString('hex'), 86, 23],
    ]);
    expect([scan.scannedTo, fs.statSync(store.shardPath(0)).size]).toEqual([
      121, 121,
    ]);
    expect(rolls).toEqual([{ created: true }]);
  });

  it('rolls over before a record that would pass the roll size and reports it', () => {
    store = storeFolder();
    const { made, rolls } = appender(140);
    const shards = [1, 2, 3, 4].map(
      (n) => made.append(slotOf(n), Buffer.alloc(30, n))?.shard,
    );
    expect(shards).toEqual([0, 0, 1, 1]);
    expect(rolls).toEqual([{ created: true }, { created: true }]);
  });

  it('creates a shard once when two writers race for it, and leaves both temporary files', () => {
    store = storeFolder();
    const [a, b] = [store.tempName(), store.tempName()];
    expect(createShard(store.folder, 1, a)).toBe(true);
    const first = fs.readFileSync(store.shardPath(1));
    expect(createShard(store.folder, 1, b)).toBe(false);
    expect(fs.readFileSync(store.shardPath(1))).toEqual(first);
    expect(
      fs
        .readdirSync(store.folder)
        .filter((n) => n.startsWith('.tmp-'))
        .sort(),
    ).toEqual([a, b].sort());
  });

  it('follows a newer shard that another writer created', () => {
    store = storeFolder();
    const slow = appender().made;
    const fast = appender(40).made;
    expect(slow.append(slotOf(1), Buffer.alloc(30))?.shard).toBe(0);
    expect(fast.append(slotOf(2), Buffer.alloc(30))?.shard).toBe(1);
    expect(slow.append(slotOf(3), Buffer.alloc(30))?.shard).toBe(1);
  });

  it('refuses a value above 4 MiB without writing', () => {
    store = storeFolder();
    const { made } = appender();
    expect(
      made.append(slotOf(1), Buffer.alloc(4 * 1024 * 1024 + 1)),
    ).toBeUndefined();
    expect(made.append(slotOf(1), Buffer.alloc(4 * 1024 * 1024))).toEqual({
      shard: 0,
    });
    expect(scanShard(store.shardPath(0)).entries).toHaveLength(1);
  });

  it('does not append to a shard of another version, and rolls past it', () => {
    store = storeFolder();
    store.writeShard(0, Buffer.from('future bytes'), 2);
    const { made } = appender();
    expect(made.append(slotOf(1), Buffer.from('v'))).toEqual({ shard: 1 });
    expect(fs.readFileSync(store.shardPath(0)).subarray(16).toString()).toBe(
      'future bytes',
    );
  });

  it('rolls past a shard that cannot be opened, and tells of it once', () => {
    store = storeFolder();
    store.writeShard(0);
    // Nothing with this name can be opened, whoever runs the test.
    fs.mkdirSync(store.shardPath(1));
    const errors: unknown[] = [];
    const made = createAppender({
      ...{ folder: store.folder, rollBytes: 1 << 20 },
      ...{ tempName: store.tempName, onRoll: () => undefined },
      onFailure: (error) => errors.push(error),
    });
    expect(made.append(slotOf(1), Buffer.from('v'))).toEqual({ shard: 2 });
    expect(made.append(slotOf(2), Buffer.from('v'))).toEqual({ shard: 2 });
    expect(errors).toEqual([expect.objectContaining({ code: 'EISDIR' })]);
    expect(scanShard(store.shardPath(2)).entries).toHaveLength(2);
  });

  needs('modesThatRefuse').it(
    'makes no file after one that it could not open itself',
    () => {
      store = storeFolder();
      const { made, rolls } = appender();
      // New files cannot be written by their own user then.
      const usual = process.umask(0o200);
      try {
        expect(made.append(slotOf(1), Buffer.from('v'))).toBeUndefined();
        expect(made.append(slotOf(2), Buffer.from('v'))).toBeUndefined();
      } finally {
        process.umask(usual);
      }
      expect(rolls).toEqual([{ created: true }]);
      expect(fs.existsSync(store.shardPath(1))).toBe(false);
      // It is tried again, since what was in the way can be gone.
      fs.chmodSync(store.shardPath(0), 0o600);
      expect(made.append(slotOf(3), Buffer.from('v'))).toEqual({ shard: 0 });
    },
  );

  it('rolls past one that another writer made in the meantime and that cannot be opened', () => {
    store = storeFolder();
    const { shardPath, tempName, folder } = store;
    let isFirst = true;
    const made = createAppender({
      ...{ folder, rollBytes: 1 << 20, onRoll: () => undefined },
      tempName: () => {
        if (isFirst) {
          fs.mkdirSync(shardPath(0));
        }
        isFirst = false;
        return tempName();
      },
    });
    expect(made.append(slotOf(1), Buffer.from('v'))).toEqual({ shard: 1 });
  });

  it('stops appending when the last shard number is full', () => {
    store = storeFolder();
    store.writeShard(0xffffffff);
    const { made } = appender(60);
    expect(made.append(slotOf(1), Buffer.alloc(40))).toEqual({
      shard: 0xffffffff,
    });
    expect(made.append(slotOf(2), Buffer.alloc(40))).toBeUndefined();
  });

  it('starts a new shard after the folder was emptied under it', () => {
    store = storeFolder();
    const { made } = appender();
    made.append(slotOf(1), Buffer.from('a'));
    for (const name of fs.readdirSync(store.folder)) {
      fs.rmSync(`${store.folder}/${name}`);
    }
    expect(made.append(slotOf(2), Buffer.from('b'))).toEqual({ shard: 0 });
    expect(scanShard(store.shardPath(0)).entries.map((e) => e.slot)).toEqual([
      slotOf(2).toString('hex'),
    ]);
  });

  it('returns undefined instead of throwing when the folder cannot be made', () => {
    store = storeFolder();
    const { made } = appender();
    fs.rmSync(store.folder, { recursive: true });
    fs.writeFileSync(store.folder, '');
    expect(made.append(slotOf(1), Buffer.from('a'))).toBeUndefined();
  });

  it('does not make a shard file when the shard it opens is gone', () => {
    store = storeFolder();
    expect(openShardForAppend(store.shardPath(7))).toBeUndefined();
    expect(fs.existsSync(store.shardPath(7))).toBe(false);
    store.writeShard(7);
    const opened = openShardForAppend(store.shardPath(7));
    expect(opened).toMatchObject({ header: { version: 1 } });
    if (opened !== undefined && 'fd' in opened) {
      fs.closeSync(opened.fd);
    }
  });

  it('never makes a shard larger than the roll size when one writer appends', () => {
    store = storeFolder();
    const { made } = appender(1000);
    for (let n = 0; n < 200; n++) {
      made.append(slotOf(n % 250), Buffer.alloc((n * 37) % 900, n));
    }
    const sizes = fs
      .readdirSync(store.folder)
      .filter((name) => name.endsWith('.shard'))
      .map((name) => fs.statSync(`${store?.folder}/${name}`).size);
    expect(sizes.length).toBeGreaterThan(10);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1000);
  });

  it('writes a record larger than the roll size to an empty shard, then rolls', () => {
    store = storeFolder();
    const { made } = appender(100);
    expect(made.append(slotOf(1), Buffer.alloc(200, 1))?.shard).toBe(0);
    expect(made.append(slotOf(2), Buffer.alloc(10, 2))?.shard).toBe(1);
  });
});
