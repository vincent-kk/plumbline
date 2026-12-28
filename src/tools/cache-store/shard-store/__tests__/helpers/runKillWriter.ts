import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createAppender } from '../../lib/append/createAppender';
import { readHostIdentity } from '../../lib/files/readHostIdentity';
import { tempFileName } from '../../lib/files/tempFileName';
import { slotHash } from '../../lib/format/slotHash';
import type { DiskCacheStore } from '../../types/shardStore';
import { KILL_NAMESPACE, type KillWorkerConfig } from './killConfig';
import { killValue } from './killValue';

/**
 * A kill-test writer: stores one record after another and journals each one after its
 * write returned. With `evict` it appends through the product appender and journals the
 * shard too, so the check can tell an evicted record from a lost one. It runs a
 * maintenance pass every `maintainEveryMs` and never returns; the coordinator kills it.
 */
export async function runKillWriter(
  config: KillWorkerConfig,
  store: DiskCacheStore,
): Promise<void> {
  const journal = path.join(
    config.journals,
    `journal-${config.id}-${process.pid}.log`,
  );
  const identity = readHostIdentity();
  const appender = createAppender({
    folder: config.folder,
    rollBytes: config.rollBytes,
    tempName: () => tempFileName(identity, process.pid),
    onRoll: () => {},
  });
  let maintained = Date.now();
  for (let n = 0; ; n++) {
    const key = `${config.id}-${process.pid}-${n}`;
    const value = killValue(key, config.values);
    if (config.evict) {
      const written = appender.append(
        slotHash(KILL_NAMESPACE, Buffer.from(key)),
        value,
      );
      if (written !== undefined) {
        fs.appendFileSync(journal, `${key} ${written.shard}\n`);
      }
    } else {
      await store.put(KILL_NAMESPACE, Buffer.from(key), value);
      fs.appendFileSync(journal, `${key}\n`);
    }
    if (Date.now() - maintained >= config.maintainEveryMs) {
      maintained = Date.now();
      await store.maintain();
    }
    await sleep(config.writeEveryMs);
  }
}
