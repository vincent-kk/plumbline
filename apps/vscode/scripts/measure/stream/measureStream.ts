// Measurement of the streamed blame (card bl-7):
// the total time of a streamed blame (`--incremental`, coalesced) against the porcelain
// blame of the same file, the time to the first streamed group, and whether the two
// tables encode to the same bytes. Every measured git process goes through the src/
// modules; the setup clone is the one exception and starts git directly,
// because the layer clones nothing.
// Usage: node scripts/measure/runMeasure.mjs scripts/measure/stream/measureStream.ts \
//          --source <repository> --work <scratch folder> [--largest 10] [--files 20]
// The source is only read: it is copied with `clone --no-hardlinks --bare`, and the copy
// is deleted at the end. Prints STREAM_OK when the median ratio of streamed to porcelain
// time is at most 1.10 and every table is equal, and STREAM_ASK otherwise.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runBlame';
import { runStreamedBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runStreamedBlame';
import { encodeEntry } from '@plumbline/core/src/tools/blame-engine/lib/entry/encodeEntry';
import { blameOptionsFor } from '@plumbline/core/src/tools/blame-engine/lib/options/blameOptionsFor';
import { createGitRunner } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { mulberry32, sample, SEED } from '../../verify/samples/seededSample';

/** The default options: `-w -M` and no ignore file. */
const OPTIONS = blameOptionsFor(
  { detectMovedLines: true, useIgnoreRevsFile: false },
  undefined,
  new Set(),
);
/** The median ratio above which streaming costs more than it brings. */
const RATIO_LIMIT = 1.1;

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
const largest = Number(option('largest', '10'));
const sampled = Number(option('files', '20'));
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

/** The median of some numbers. */
const median = (values: number[]) =>
  values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Blames each chosen file both ways, twice in alternating order, and prints the times. */
async function main(): Promise<void> {
  fs.mkdirSync(work, { recursive: true });
  const clone = path.join(work, 'stream.git');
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
    const head = Buffer.from(headRun.value).toString().trim();
    const listing = await runner.run(wt, [
      'ls-tree',
      '-r',
      '-z',
      '--format=%(objectmode) %(objectsize) %(path)',
      head,
    ]);
    const files = (listing.ok ? Buffer.from(listing.value).toString() : '')
      .split('\0')
      .map((entry) => /^100644 (\d+) (.+)$/.exec(entry))
      .filter(
        (match): match is RegExpExecArray =>
          match !== null && Number(match[1]) > 0,
      )
      .map((match) => ({ file: match[2]!, bytes: Number(match[1]) }))
      .sort((a, b) => b.bytes - a.bytes);
    const chosen = [
      ...files.slice(0, largest),
      ...sample(files.slice(largest), sampled, mulberry32(SEED)),
    ];
    const porcelain = async (name: Buffer) => {
      const started = performance.now();
      const run = await runBlame(runner, wt, name, head, OPTIONS);
      return { ms: performance.now() - started, run };
    };
    const streamed = async (name: Buffer) => {
      const started = performance.now();
      let firstMs: number | undefined;
      const run = await runStreamedBlame(runner, wt, name, head, OPTIONS, {
        onGroups: () => (firstMs ??= performance.now() - started),
      });
      return { ms: performance.now() - started, firstMs, run };
    };
    const rows: Array<{
      file: string;
      bytes: number;
      lines: number;
      porcelainMs: number;
      streamedMs: number;
      firstGroupMs: number;
      ratio: number;
      equal: boolean;
    }> = [];
    for (const { file, bytes } of chosen) {
      const name = Buffer.from(file);
      const p1 = await porcelain(name);
      const s1 = await streamed(name);
      const s2 = await streamed(name);
      const p2 = await porcelain(name);
      if (!p1.run.ok || !s1.run.ok || !s2.run.ok || !p2.run.ok) {
        continue;
      }
      const width = head.length / 2;
      const a = encodeEntry(s1.run.value.blame, width);
      const b = encodeEntry(p1.run.value.blame, width);
      const porcelainMs = (p1.ms + p2.ms) / 2;
      const streamedMs = (s1.ms + s2.ms) / 2;
      rows.push({
        file,
        bytes,
        lines: p1.run.value.blame.lineCount,
        porcelainMs,
        streamedMs,
        firstGroupMs: ((s1.firstMs ?? s1.ms) + (s2.firstMs ?? s2.ms)) / 2,
        ratio: streamedMs / porcelainMs,
        equal: a !== undefined && b !== undefined && Buffer.from(a).equals(b),
      });
    }
    fs.writeFileSync(
      path.join(work, 'stream-raw.json'),
      JSON.stringify({ seed: SEED, head, rows }, null, 2),
    );
    console.log(
      '| lines | bytes | porcelain ms | streamed ms | first group ms | ratio | equal |',
    );
    console.log('|---|---|---|---|---|---|---|');
    for (const row of rows.slice().sort((a, b) => b.lines - a.lines)) {
      console.log(
        `| ${row.lines} | ${row.bytes} | ${row.porcelainMs.toFixed(1)} | ${row.streamedMs.toFixed(1)} | ${row.firstGroupMs.toFixed(1)} | ${row.ratio.toFixed(3)} | ${row.equal ? 'yes' : 'NO'} |`,
      );
    }
    const ratio = median(rows.map((row) => row.ratio));
    const different = rows.filter((row) => !row.equal).map((row) => row.file);
    console.log(
      `files ${rows.length}; median ratio ${ratio.toFixed(3)} (limit ${RATIO_LIMIT}); largest-file ratio median ${median(rows.slice(0, largest).map((row) => row.ratio)).toFixed(3)}; first group median ${median(rows.map((row) => row.firstGroupMs)).toFixed(1)} ms; different tables ${different.length}`,
    );
    console.log(
      ratio <= RATIO_LIMIT && different.length === 0 && rows.length > 0
        ? 'STREAM_OK'
        : `STREAM_ASK ${JSON.stringify(different)}`,
    );
  } finally {
    fs.rmSync(clone, { recursive: true, force: true });
  }
}

void main();
