// Measurement of the first line end: the time until the line end of a
// newly opened file has its text, without a cache entry and with one. It runs the
// product path minus the editor: key, shared entry or blame, and the name of line 1's
// commit. Every measured git process goes through the src/ modules; the setup clone is
// the one exception and starts git directly, because the layer clones nothing.
// Usage: node scripts/measure/runMeasure.mjs scripts/measure/first-line/measureFirstLine.ts \
//          --source <repository> --work <scratch folder> [--files 12]
// The copy is a `clone --no-hardlinks --bare`, so the working tree check (`diff --quiet`,
// one more git process) is not part of the time; the copy is deleted at the end.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BLAME_NAMESPACE } from '@plumbline/core/src/tools/blame-engine/constants/blameFormat';
import { createCommitInfoReader } from '@plumbline/core/tools/blame-engine';
import { decodeEntry } from '@plumbline/core/src/tools/blame-engine/lib/entry/decodeEntry';
import { encodeEntry } from '@plumbline/core/src/tools/blame-engine/lib/entry/encodeEntry';
import { serializeKey } from '@plumbline/core/src/tools/blame-engine/lib/entry/serializeKey';
import { runBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runBlame';
import { blameOptionsFor } from '@plumbline/core/src/tools/blame-engine/lib/options/blameOptionsFor';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { createGitRunner } from '@plumbline/core/tools/git';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { mulberry32, sample, SEED } from '../../verify/samples/seededSample';

/** The options of a first blame: `-w -M` and no ignore file. */
const OPTIONS = blameOptionsFor(
  { detectMovedLines: true, useIgnoreRevsFile: false },
  undefined,
  new Set(),
);

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};
const source = path.resolve(option('source'));
const work = path.resolve(option('work'));
const fileCount = Number(option('files', '12'));
const environment = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

/** Starts the setup clone outside the invocation layer. */
function setupClone(target: string): void {
  const result = spawnSync(
    'git',
    ['clone', '-q', '--no-hardlinks', '--bare', source, target],
    { env: environment },
  );
  if (result.status !== 0) {
    throw new Error(`setup clone: ${result.stderr.toString()}`);
  }
}

/** The median and the largest of some milliseconds. */
const spread = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b);
  return {
    median: sorted[Math.floor(sorted.length / 2)] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
  };
};

/** Opens each sampled file twice, without and with its cache entry, and prints the times. */
async function main(): Promise<void> {
  fs.mkdirSync(work, { recursive: true });
  const clone = path.join(work, 'first-line.git');
  fs.rmSync(clone, { recursive: true, force: true });
  setupClone(clone);
  try {
    const runner = createGitRunner({
      environment,
      processorCount: os.availableParallelism(),
    });
    const wt: RepoWorktree = {
      root: clone,
      gitDir: clone,
      commonDir: clone,
      partialClone: false,
    };
    const headRun = await runner.run(wt, ['rev-parse', 'HEAD']);
    if (!headRun.ok) {
      throw new Error(`rev-parse HEAD: ${JSON.stringify(headRun.error)}`);
    }
    const viewed = Buffer.from(headRun.value).toString().trim();
    const listing = await runner.run(wt, [
      'ls-tree',
      '-r',
      '-z',
      '--format=%(objectmode) %(objectsize) %(path)',
      viewed,
    ]);
    const files = (listing.ok ? Buffer.from(listing.value).toString() : '')
      .split('\0')
      .map((entry) => /^100644 (\d+) (.+)$/.exec(entry))
      .filter(
        (match): match is RegExpExecArray =>
          match !== null && Number(match[1]) > 0,
      )
      .map((match) => ({ file: match[2]!, bytes: Number(match[1]) }));
    const chosen = sample(files, fileCount, mulberry32(SEED));
    const store = createMemoryCacheStore();
    const open = async (file: string) => {
      const started = performance.now();
      const keys = createKeyMemory(runner);
      const commits = createCommitInfoReader(runner);
      const key = await keys.keyFor(
        wt,
        Buffer.from(file),
        viewed,
        OPTIONS.keyText,
      );
      if (!key.ok) {
        return undefined;
      }
      const keyBytes = serializeKey(key.value);
      const stored = await store.get(BLAME_NAMESPACE, keyBytes);
      let blame = stored === undefined ? undefined : decodeEntry(stored);
      const cached = blame !== undefined;
      if (blame === undefined) {
        const run = await runBlame(
          runner,
          wt,
          Buffer.from(file),
          viewed,
          OPTIONS,
        );
        if (!run.ok) {
          return undefined;
        }
        blame = run.value.blame;
        const entry = encodeEntry(blame, key.value.commit.length / 2);
        if (entry !== undefined) {
          await store.put(BLAME_NAMESPACE, keyBytes, entry);
        }
      }
      const first = blame.groups[0]?.commit;
      if (first !== undefined) {
        await commits.read(wt, [first]);
      }
      return {
        ms: performance.now() - started,
        cached,
        lines: blame.lineCount,
      };
    };
    const rows: Array<{
      file: string;
      bytes: number;
      lines: number;
      coldMs: number;
      cachedMs: number;
    }> = [];
    for (const { file, bytes } of chosen) {
      const cold = await open(file);
      const warm = await open(file);
      if (
        cold !== undefined &&
        warm !== undefined &&
        !cold.cached &&
        warm.cached
      ) {
        rows.push({
          file,
          bytes,
          lines: cold.lines,
          coldMs: cold.ms,
          cachedMs: warm.ms,
        });
      }
    }
    fs.writeFileSync(
      path.join(work, 'first-line-raw.json'),
      JSON.stringify({ seed: SEED, head: viewed, rows }, null, 2),
    );
    console.log('| lines | bytes | without cache ms | with cache ms |');
    console.log('|---|---|---|---|');
    for (const row of rows.sort((a, b) => a.lines - b.lines)) {
      console.log(
        `| ${row.lines} | ${row.bytes} | ${row.coldMs.toFixed(1)} | ${row.cachedMs.toFixed(1)} |`,
      );
    }
    const cold = spread(rows.map((row) => row.coldMs));
    const warm = spread(rows.map((row) => row.cachedMs));
    console.log(
      `files ${rows.length}; without cache median ${cold.median.toFixed(1)} ms, max ${cold.max.toFixed(1)} ms; with cache median ${warm.median.toFixed(1)} ms, max ${warm.max.toFixed(1)} ms`,
    );
  } finally {
    fs.rmSync(clone, { recursive: true, force: true });
  }
}

void main();
