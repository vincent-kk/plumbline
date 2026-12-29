// Index readiness of a full disk cache (card cs-11):
// fills 512 MiB of 16 MiB shards through the product appender with values of 200 to
// 36,000 bytes (median near the 18,000 of real entries), writes every closed shard's index file,
// then times a new store from creation to `ready` five times with the index files and
// five times after deleting them. The file system cache is warm.
// It works in a new folder of its own there, which is deleted at the end.
// Usage: pnpm run vscode measure scripts/measure/shard-index/measureIndexReady.ts --work <folder>
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createAppender } from '@plumbline/core/src/tools/cache-store/shard-store/lib/append/createAppender';
import { listFolder } from '@plumbline/core/src/tools/cache-store/shard-store/lib/files/listFolder';
import { shardFileName } from '@plumbline/core/src/tools/cache-store/shard-store/lib/format/shardFileName';
import { indexShard } from '@plumbline/core/src/tools/cache-store/shard-store/lib/index/indexShard';
import { createDiskCacheStore } from '@plumbline/core/src/tools/cache-store/shard-store/lib/store/createDiskCacheStore';

const at = process.argv.indexOf('--work');
const parent = path.resolve(at > 0 ? process.argv[at + 1]! : os.tmpdir());
fs.mkdirSync(parent, { recursive: true });
const work = fs.mkdtempSync(path.join(parent, 'plumbline-index-ready-'));
const folder = path.join(work, 'shards');
const TOTAL = 512 * 1024 * 1024;
const RUNS = 5;

async function timeReady(): Promise<{
  ms: number;
  buildMs: number;
  entries: number;
  shards: number;
}> {
  const started = performance.now();
  const store = createDiskCacheStore({
    folder,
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
  const report = await store.ready;
  const ms = performance.now() - started;
  store.close();
  return {
    ms,
    buildMs: report.ms,
    entries: report.entries,
    shards: report.shards,
  };
}

async function main(): Promise<void> {
  fs.mkdirSync(folder, { recursive: true });
  const appender = createAppender({
    folder,
    rollBytes: 16 * 1024 * 1024,
    tempName: () => `.tmp-measure-${crypto.randomBytes(4).toString('hex')}`,
    onRoll: () => {},
  });
  let written = 0;
  let records = 0;
  const fillStarted = performance.now();
  while (written < TOTAL) {
    const size = 200 + crypto.randomInt(36_000 - 200 + 1);
    const slot = crypto.randomBytes(16);
    if (appender.append(slot, crypto.randomBytes(size)) !== undefined) {
      written += 12 + 16 + size;
      records += 1;
    }
  }
  appender.close();
  const fillMs = performance.now() - fillStarted;
  const shards = listFolder(folder).shards;
  for (const shard of shards.slice(0, -1)) {
    indexShard(folder, shard, `.tmp-index-${shard}`);
  }
  const withFiles: Awaited<ReturnType<typeof timeReady>>[] = [];
  for (let run = 0; run < RUNS; run++) {
    withFiles.push(await timeReady());
  }
  for (const shard of shards) {
    fs.rmSync(path.join(folder, shardFileName(shard, 'index')), {
      force: true,
    });
  }
  const scanned: Awaited<ReturnType<typeof timeReady>>[] = [];
  for (let run = 0; run < RUNS; run++) {
    scanned.push(await timeReady());
  }
  const median = (values: number[]) =>
    [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
  const row = (label: string, runs: typeof scanned) =>
    `| ${label} | ${runs.map((r) => r.ms.toFixed(1)).join(', ')} | ${median(runs.map((r) => r.ms)).toFixed(1)} | ${runs[0]!.entries} |`;
  const bytes = shards.reduce(
    (sum, n) =>
      sum + fs.statSync(path.join(folder, shardFileName(n, 'shard'))).size,
    0,
  );
  console.log(
    [
      `filled ${records} records, ${bytes} bytes in ${shards.length} shards in ${(fillMs / 1000).toFixed(1)} s`,
      '',
      '| condition | creation to ready, ms (5 runs) | median ms | entries |',
      '| --- | --- | --- | --- |',
      row('index files for closed shards', withFiles),
      row('no index files (every shard scanned with CRC)', scanned),
      '',
      `machine: ${os.cpus()[0]?.model ?? 'unknown'}, ${os.platform()} ${os.release()}, node ${process.version}; file system cache warm`,
    ].join('\n'),
  );
  fs.rmSync(work, { recursive: true, force: true });
}

void main();
