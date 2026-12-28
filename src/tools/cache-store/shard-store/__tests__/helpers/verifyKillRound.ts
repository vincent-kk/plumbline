import * as fs from 'node:fs';
import * as path from 'node:path';
import { listFolder } from '../../lib/files/listFolder';
import { buildIndex } from '../../lib/index/buildIndex';
import { createDiskCacheStore } from '../../lib/store/createDiskCacheStore';
import { KILL_NAMESPACE, type KillValues } from './killConfig';
import { killValue } from './killValue';
import { readCommitted } from './readCommitted';

/** What a kill round left behind. */
export interface KillRoundResult {
  readonly committed: number;
  /** Committed records a fresh store cannot read, though their shard was not evicted. */
  readonly lostCommitted: number;
  /** Committed records read with other bytes. */
  readonly corruptCommitted: number;
  /** Committed records in shards that eviction deleted. */
  readonly evictedCommitted: number;
  readonly reads: number;
  /** Reads during the round that returned other bytes than the writer stored. */
  readonly corruptReads: number;
  /** Slots whose entry differs between an index from index files and one from scans. */
  readonly indexMismatch: number;
  /** Remaining shards with an index file; above 0, the comparison tested index files. */
  readonly indexedShards: number;
  readonly shards: number;
  /** The most a shard grew past the roll-over size. */
  readonly maxOverflowBytes: number;
}

/**
 * Checks a kill round's folder with a fresh store: every committed record must read
 * back whole unless its shard was evicted, no reader saw damaged bytes, and index files
 * must give the index a scan gives.
 */
export async function verifyKillRound(o: {
  folder: string;
  journals: string;
  rollBytes: number;
  values: KillValues;
}): Promise<KillRoundResult> {
  const committed = readCommitted(o.journals);
  const remaining = new Set(listFolder(o.folder).shards);
  const store = createDiskCacheStore({
    folder: o.folder,
    limits: () => ({
      maxBytes: Number.MAX_SAFE_INTEGER,
      maxIdleMs: Number.MAX_SAFE_INTEGER,
    }),
    defer: (task, delayMs) => {
      if (delayMs === 0) {
        setImmediate(task);
      }
      return { cancel: () => {} };
    },
  });
  await store.ready;
  let lostCommitted = 0;
  let corruptCommitted = 0;
  let evictedCommitted = 0;
  for (const { key, shard } of committed) {
    const value = await store.get(KILL_NAMESPACE, Buffer.from(key));
    if (value === undefined) {
      const evicted = shard !== undefined && !remaining.has(shard);
      evictedCommitted += evicted ? 1 : 0;
      lostCommitted += evicted ? 0 : 1;
    } else if (!Buffer.from(value).equals(killValue(key, o.values))) {
      corruptCommitted += 1;
    }
  }
  store.close();
  const fromFiles = (await buildIndex(o.folder, { useIndexFiles: true })).index;
  const scanned = (await buildIndex(o.folder, { useIndexFiles: false })).index;
  const slots = new Set([...fromFiles.keys(), ...scanned.keys()]);
  const indexMismatch = [...slots].filter(
    (slot) =>
      JSON.stringify(fromFiles.get(slot)) !== JSON.stringify(scanned.get(slot)),
  ).length;
  const logs = fs
    .readdirSync(o.journals)
    .filter((name) => name.startsWith('reads-'));
  const lines = logs.flatMap((name) =>
    fs.readFileSync(path.join(o.journals, name), 'utf8').split('\n'),
  );
  const sizes = [...remaining].map(
    (n) =>
      fs.statSync(path.join(o.folder, `${String(n).padStart(10, '0')}.shard`))
        .size,
  );
  return {
    committed: committed.length,
    lostCommitted,
    corruptCommitted,
    evictedCommitted,
    reads: lines.filter((line) => line === 'READ 50').length * 50,
    corruptReads: lines.filter((line) => line.startsWith('CORRUPT ')).length,
    indexMismatch,
    indexedShards: [...remaining].filter((n) =>
      fs.existsSync(
        path.join(o.folder, `${String(n).padStart(10, '0')}.index`),
      ),
    ).length,
    shards: remaining.size,
    maxOverflowBytes: Math.max(0, ...sizes.map((size) => size - o.rollBytes)),
  };
}
