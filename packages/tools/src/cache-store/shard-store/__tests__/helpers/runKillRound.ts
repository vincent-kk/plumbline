import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { WorkerProcess } from '#tools/__tests__/helpers/forkBundledWorker';
import type { ShardLimits } from '../../types/shardStore';
import type { KillValues, KillWorkerConfig } from './killConfig';
import { readCommitted } from './readCommitted';
import { verifyKillRound, type KillRoundResult } from './verifyKillRound';

/** A small seeded generator, so a round's kill times repeat. */
const seeded = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
  return seed / 2 ** 31;
};

/**
 * Runs one kill round (card `cs-10`): 8 writers and 4 readers work on one store folder
 * while one of them, chosen at random, is killed with SIGKILL every 10 to 100 ms and
 * started again; then every worker is killed and the folder is checked. The kills go on past
 * `kills` until more than `minCommitted` records are committed, since a busy machine slows the
 * writers but not the kills.
 * @param fork - Forks the bundled `killWorker.ts` with its JSON configuration.
 */
export async function runKillRound(o: {
  fork: (args: readonly string[]) => WorkerProcess;
  work: string;
  kills: number;
  minCommitted?: number;
  rollBytes: number;
  values: KillValues;
  limits: ShardLimits;
  evict: boolean;
  writeEveryMs: number;
  maintainEveryMs: number;
  seed: number;
}): Promise<KillRoundResult> {
  const folder = path.join(o.work, 'store');
  const journals = path.join(o.work, 'journals');
  fs.mkdirSync(folder, { recursive: true });
  fs.mkdirSync(journals, { recursive: true });
  const random = seeded(o.seed);
  const roles = [
    ...Array<'writer'>(8).fill('writer'),
    ...Array<'reader'>(4).fill('reader'),
  ];
  const start = (id: number) => {
    const config: KillWorkerConfig = {
      role: roles[id]!,
      id,
      folder,
      journals,
      rollBytes: o.rollBytes,
      values: o.values,
      limits: o.limits,
      evict: o.evict,
      writeEveryMs: o.writeEveryMs,
      maintainEveryMs: o.maintainEveryMs,
    };
    return o.fork([JSON.stringify(config)]);
  };
  const workers = roles.map((_, id) => start(id));
  const isEnough = () =>
    o.minCommitted === undefined ||
    readCommitted(journals).length > o.minCommitted;
  for (let n = 0; n < o.kills || !isEnough(); n++) {
    await sleep(10 + random() * 90);
    const id = Math.floor(random() * workers.length);
    workers[id]!.kill();
    await workers[id]!.exited;
    workers[id] = start(id);
  }
  await sleep(200);
  workers.forEach((worker) => worker.kill());
  await Promise.all(workers.map((worker) => worker.exited));
  return verifyKillRound({
    folder,
    journals,
    rollBytes: o.rollBytes,
    values: o.values,
  });
}
