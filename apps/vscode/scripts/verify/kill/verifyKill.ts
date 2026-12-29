// The full kill test of the disk store (cards cs-10 and cs-11). Run: pnpm run vscode verify:kill [--work <folder>].
// The quick round runs in `pnpm test`; this one runs 300 kills for each roll-over size of
// 1, 4 and 16 MiB, without and with eviction, with values from 200 B to 4 MiB. It forks
// its own bundle with `--kill-worker <json>` for each worker; it starts no git.
import { fork } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { KillWorkerConfig } from '@plumbline/core/src/tools/cache-store/shard-store/__tests__/helpers/killConfig';
import { runKillRound } from '@plumbline/core/src/tools/cache-store/shard-store/__tests__/helpers/runKillRound';
import { startKillWorker } from '@plumbline/core/src/tools/cache-store/shard-store/__tests__/helpers/startKillWorker';

const MIB = 1024 * 1024;
const VALUES = {
  small: [200, 64 * 1024],
  large: [64 * 1024, 4 * MIB],
  largeShare: 0.02,
} as const;

const forkSelf = (args: readonly string[]) => {
  const child = fork(process.argv[1]!, ['--kill-worker', ...args], {
    stdio: 'ignore',
  });
  const exited = new Promise<void>((resolve) =>
    child.once('exit', () => resolve()),
  );
  return { kill: () => child.kill('SIGKILL'), exited };
};

async function coordinate(work: string): Promise<boolean> {
  const rows: string[] = [];
  let clean = true;
  for (const evict of [false, true]) {
    for (const roll of [1, 4, 16]) {
      const round = path.join(work, `${evict ? 'evict' : 'keep'}-${roll}mib`);
      fs.rmSync(round, { recursive: true, force: true });
      const started = Date.now();
      const result = await runKillRound({
        fork: forkSelf,
        work: round,
        kills: 300,
        rollBytes: roll * MIB,
        values: VALUES,
        limits: {
          maxBytes: evict ? 8 * roll * MIB : Number.MAX_SAFE_INTEGER,
          maxIdleMs: Number.MAX_SAFE_INTEGER,
        },
        evict,
        writeEveryMs: 50,
        maintainEveryMs: evict ? 100 : 300,
        seed: 20_261_222 + roll,
      });
      fs.rmSync(round, { recursive: true, force: true });
      const failed =
        result.lostCommitted +
        result.corruptCommitted +
        result.corruptReads +
        result.indexMismatch;
      clean &&= failed === 0 && result.indexedShards > 0;
      rows.push(
        [
          evict ? 'evict' : 'keep',
          `${roll} MiB`,
          300,
          result.committed,
          result.lostCommitted,
          result.corruptCommitted,
          result.reads,
          result.corruptReads,
          result.indexMismatch,
          result.indexedShards,
          result.evictedCommitted,
          result.shards,
          result.maxOverflowBytes,
          `${((Date.now() - started) / 1000).toFixed(1)} s`,
        ].join(' | '),
      );
      console.log(rows.at(-1));
    }
  }
  console.log(
    '\n| condition | roll | kills | committed | lost | corrupt | reads | corrupt reads | index mismatch | indexed shards | evicted | shards | max overflow bytes | time |',
  );
  rows.forEach((row) => console.log(`| ${row} |`));
  console.log(
    `\nmachine: ${os.cpus()[0]?.model ?? 'unknown'}, ${os.platform()} ${os.release()}, node ${process.version}`,
  );
  return clean;
}

if (process.argv[2] === '--kill-worker') {
  const config: KillWorkerConfig = JSON.parse(process.argv[3] ?? '{}');
  startKillWorker(config);
} else {
  const at = process.argv.indexOf('--work');
  const work =
    at > 0
      ? process.argv[at + 1]!
      : path.join(os.tmpdir(), 'plumbline-kill-full');
  void coordinate(work).then((clean) => {
    console.log(clean ? 'KILL_OK' : 'KILL_FAILED');
    process.exit(clean ? 0 : 1);
  });
}
