// filid:contract AC-shard-store-index-file
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppender } from '../lib/append/createAppender';
import { shardFileName } from '../lib/format/shardFileName';
import { buildIndex } from '../lib/index/buildIndex';
import { decodeShardIndex } from '../lib/index/decodeShardIndex';
import { encodeShardIndex } from '../lib/index/encodeShardIndex';
import { indexShard } from '../lib/index/indexShard';
import { slotOf, storeFolder } from './helpers/storeFolder';

const SALT = Buffer.alloc(8, 9);

describe('index files of closed shards', () => {
  let store: ReturnType<typeof storeFolder>;
  afterEach(() => store?.dispose());

  /** Fills `shards` small shards with overlapping slots and indexes every closed one. */
  const filled = (shards: number) => {
    store = storeFolder();
    const appender = createAppender({
      folder: store.folder,
      rollBytes: 240,
      tempName: store.tempName,
      onRoll: () => {},
    });
    let inLast = 0;
    // The bound ends the test when a fault never fills a shard.
    for (let n = 0; inLast < 3 && n < 1000; n++) {
      const written = appender.append(slotOf(n % 7), Buffer.alloc(40, n));
      inLast += written?.shard === shards - 1 ? 1 : 0;
    }
    appender.close();
    for (let shard = 0; shard < shards - 1; shard++) {
      expect(
        indexShard(store.folder, shard, store.tempName()),
        `index of ${shard}`,
      ).toBe(true);
    }
    return store;
  };
  const indexPath = (n: number) =>
    path.join(store.folder, shardFileName(n, 'index'));
  const asObject = (index: Map<string, unknown>) =>
    Object.fromEntries([...index].sort());

  it('round-trips its entries, the newest per slot, in slot order', () => {
    const body = encodeShardIndex(SALT, 500, [
      { slot: slotOf(2).toString('hex'), offset: 16, length: 20 },
      { slot: slotOf(1).toString('hex'), offset: 48, length: 20 },
      { slot: slotOf(2).toString('hex'), offset: 80, length: 30 },
    ]);
    expect(body.subarray(0, 4).toString()).toBe('PLIX');
    expect(decodeShardIndex(body)).toEqual({
      salt: SALT,
      coveredBytes: 500,
      entries: [
        { slot: slotOf(1).toString('hex'), offset: 48, length: 20 },
        { slot: slotOf(2).toString('hex'), offset: 80, length: 30 },
      ],
    });
  });

  it('gives an index equal per key to one built by scanning every shard', async () => {
    filled(20);
    const fromFiles = await buildIndex(store.folder, { useIndexFiles: true });
    const scanned = await buildIndex(store.folder, { useIndexFiles: false });
    expect(asObject(fromFiles.index)).toEqual(asObject(scanned.index));
    expect(fromFiles.index.size).toBe(7);
    expect([fromFiles.report.fromIndexFiles, fromFiles.report.scanned]).toEqual(
      [19, 1],
    );
    expect([scanned.report.fromIndexFiles, scanned.report.scanned]).toEqual([
      0, 20,
    ]);
  });

  it('scans a closed shard without an index file', async () => {
    filled(4);
    fs.rmSync(indexPath(1));
    const built = await buildIndex(store.folder, { useIndexFiles: true });
    expect([built.report.fromIndexFiles, built.report.scanned]).toEqual([2, 2]);
    expect(asObject(built.index)).toEqual(
      asObject(
        (await buildIndex(store.folder, { useIndexFiles: false })).index,
      ),
    );
  });

  it('scans a shard whose index file is damaged or belongs to another shard', async () => {
    filled(4);
    const damaged = fs.readFileSync(indexPath(0));
    damaged[damaged.length - 1] ^= 1;
    fs.writeFileSync(indexPath(0), damaged);
    fs.copyFileSync(indexPath(2), indexPath(1));
    const built = await buildIndex(store.folder, { useIndexFiles: true });
    expect([built.report.fromIndexFiles, built.report.scanned]).toEqual([1, 3]);
    expect(asObject(built.index)).toEqual(
      asObject(
        (await buildIndex(store.folder, { useIndexFiles: false })).index,
      ),
    );
  });

  it('finds a record appended to a shard after its index file was written', async () => {
    filled(3);
    const late = createAppender({
      folder: store.folder,
      rollBytes: 1 << 20,
      tempName: store.tempName,
      onRoll: () => {},
    });
    fs.renameSync(store.shardPath(2), path.join(store.folder, 'aside'));
    expect(late.append(slotOf(99), Buffer.from('late'))?.shard).toBe(1);
    late.close();
    fs.renameSync(path.join(store.folder, 'aside'), store.shardPath(2));
    const built = await buildIndex(store.folder, { useIndexFiles: true });
    expect(built.index.get(slotOf(99).toString('hex'))?.shard).toBe(1);
    expect(built.report.fromIndexFiles).toBe(2);
  });

  it('reads no index file without its shard and nothing of a shard of another version', async () => {
    filled(3);
    fs.copyFileSync(
      indexPath(0),
      path.join(store.folder, shardFileName(7, 'index')),
    );
    store.writeShard(5, Buffer.from('future'), 2);
    expect(indexShard(store.folder, 5, store.tempName())).toBe(false);
    const built = await buildIndex(store.folder, { useIndexFiles: true });
    expect([...built.index.values()].every((entry) => entry.shard <= 2)).toBe(
      true,
    );
    expect(built.shards.get(5)?.version).toBe(2);
    expect(
      fs.existsSync(path.join(store.folder, shardFileName(5, 'index'))),
    ).toBe(false);
  });

  it.each([
    ['a length below a slot', 16, 15],
    ['a length above the largest value', 16, 4 * 1024 * 1024 + 17],
    ['an offset inside the shard header', 15, 40],
    ['a record past the covered bytes', 16, 1000],
  ])('throws away an index file with %s', (_, offset, length) => {
    const file = encodeShardIndex(SALT, 500, [
      { slot: slotOf(1).toString('hex'), offset, length },
    ]);
    expect(decodeShardIndex(file)).toBeUndefined();
  });
});
