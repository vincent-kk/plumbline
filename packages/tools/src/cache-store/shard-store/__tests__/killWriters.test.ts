// filid:contract AC-shard-store-kill
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundleWorker } from '#tools/__tests__/helpers/forkBundledWorker';
import { slotHash } from '../lib/format/slotHash';
import { buildIndex } from '../lib/index/buildIndex';
import { KILL_NAMESPACE } from './helpers/killConfig';
import { readCommitted } from './helpers/readCommitted';
import { runKillRound } from './helpers/runKillRound';
import { verifyKillRound } from './helpers/verifyKillRound';

const VALUES = { small: [200, 4096] } as const;

describe('killed writers and readers', () => {
  let worker: Awaited<ReturnType<typeof bundleWorker>>;
  let work: string;
  beforeAll(async () => {
    worker = await bundleWorker(
      path.join(__dirname, 'helpers', 'killWorker.ts'),
    );
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-kill-'));
  });
  afterAll(() => {
    worker?.dispose();
    fs.rmSync(work, { recursive: true, force: true });
  });

  it('loses no committed record and reads no damaged value under 40 kills, and the check sees one flipped byte', async () => {
    const result = await runKillRound({
      fork: worker.fork,
      work,
      kills: 40,
      minCommitted: 500,
      rollBytes: 256 * 1024,
      values: VALUES,
      limits: {
        maxBytes: Number.MAX_SAFE_INTEGER,
        maxIdleMs: Number.MAX_SAFE_INTEGER,
      },
      evict: false,
      writeEveryMs: 2,
      maintainEveryMs: 300,
      seed: 20_261_222,
    });
    expect(result.committed).toBeGreaterThan(500);
    expect(result.shards).toBeGreaterThan(2);
    expect(result.indexedShards).toBeGreaterThan(0);
    expect(result.reads).toBeGreaterThan(0);
    expect([
      result.lostCommitted,
      result.corruptCommitted,
      result.corruptReads,
      result.indexMismatch,
    ]).toEqual([0, 0, 0, 0]);
    const folder = path.join(work, 'store');
    const index = (await buildIndex(folder, { useIndexFiles: false })).index;
    const victim = index.get(
      slotHash(
        KILL_NAMESPACE,
        Buffer.from(readCommitted(path.join(work, 'journals'))[0]!.key),
      ).toString('hex'),
    )!;
    const file = path.join(
      folder,
      `${String(victim.shard).padStart(10, '0')}.shard`,
    );
    const bytes = fs.readFileSync(file);
    bytes[victim.offset + 12 + 16] ^= 1;
    fs.writeFileSync(file, bytes);
    const flipped = await verifyKillRound({
      folder,
      journals: path.join(work, 'journals'),
      rollBytes: 256 * 1024,
      values: VALUES,
    });
    expect(flipped.lostCommitted + flipped.corruptCommitted).toBe(1);
  }, 180_000);
});
