import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { DiskCacheStore } from '../../types/shardStore';
import { KILL_NAMESPACE, type KillWorkerConfig } from './killConfig';
import { killValue } from './killValue';
import { readCommitted } from './readCommitted';

/**
 * A kill-test reader: reads committed records at random and logs every value whose
 * bytes differ from what its writer stored, and every 50 reads. It runs a maintenance
 * pass every `maintainEveryMs`, so rescue and eviction meet kills too, and never returns.
 */
export async function runKillReader(
  config: KillWorkerConfig,
  store: DiskCacheStore,
): Promise<void> {
  const log = path.join(
    config.journals,
    `reads-${config.id}-${process.pid}.log`,
  );
  let committed = readCommitted(config.journals);
  let maintained = Date.now();
  for (let n = 1; ; n++) {
    committed = n % 20 === 0 ? readCommitted(config.journals) : committed;
    const pick = committed[Math.floor(Math.random() * committed.length)];
    const value =
      pick === undefined
        ? undefined
        : await store.get(KILL_NAMESPACE, Buffer.from(pick.key));
    if (
      pick !== undefined &&
      value !== undefined &&
      !Buffer.from(value).equals(killValue(pick.key, config.values))
    ) {
      fs.appendFileSync(log, `CORRUPT ${pick.key}\n`);
    }
    if (n % 50 === 0) {
      fs.appendFileSync(log, 'READ 50\n');
    }
    if (Date.now() - maintained >= config.maintainEveryMs) {
      maintained = Date.now();
      await store.maintain();
    }
    await sleep(1);
  }
}
