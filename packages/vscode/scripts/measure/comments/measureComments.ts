// Measures the judgement of comments on a real repository, as a filter asks for it.
// Usage: pnpm run vscode measure:comments --folder <repository> [--commits 300]
// It compares the newest commit with the one so many commits before it, takes 300 files of that and asks for all of
// them at once. It prints how long that takes, how long the thread that asks is held up at most, and the memory of the
// whole program before, with the compiler, and after its thread has ended. It reads the repository only.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import type * as Esbuild from 'esbuild';
import {
  createCommentJudge,
  createCompilerThread,
} from '@plumbline/core/features/pull-request/diff';
import { readChanges } from '@plumbline/core/src/features/pull-request/diff/lib/changes/readChanges';
import { createGitRunner } from '@plumbline/core/tools/git';

const FILES = 300;
/** Loaded while it runs, since it cannot be part of a file that it makes itself. */
const { buildSync }: typeof Esbuild = createRequire(
  path.resolve('package.json'),
)('esbuild');

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const root = path.resolve(option('folder', '.'));
const commits = Number(option('commits', '300'));
if (!fs.existsSync(path.join(root, '.git')) || !(commits >= 1)) {
  throw new Error('--folder is a repository, and --commits is 1 or more');
}

const gitDir = path.join(root, '.git');
const wt = { root, gitDir, commonDir: gitDir, partialClone: false };
const runner = createGitRunner({
  environment: process.env,
  processorCount: os.availableParallelism(),
});
const { signal } = new AbortController();
/**
 * Tells the memory that the program has, and on macOS what it really uses of that: the system counts freed memory as
 * its own until another program needs it.
 */
function memory(): string {
  const had = `${Math.round(process.memoryUsage().rss / 1e6)}`;
  const { stdout } = spawnSync(
    ...(['/usr/bin/footprint', [String(process.pid)]] as const),
    { encoding: 'utf8' },
  );
  const used = /Footprint: ([\d.]+ \w+)/.exec(stdout ?? '')?.[1];
  return used === undefined ? had : `${had} (uses ${used})`;
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Asks for all the files at once, and tells how long the asking thread stood still meanwhile. */
async function ask(
  judge: ReturnType<typeof createCommentJudge>,
  ...[span, files]: [
    span: Parameters<typeof judge.judgeAll>[1],
    files: Parameters<typeof judge.judgeAll>[2],
  ]
) {
  const delay = monitorEventLoopDelay({ resolution: 1 });
  delay.enable();
  const begun = performance.now();
  const answers = await judge.judgeAll(wt, span, files, signal);
  const ms = Math.round(performance.now() - begun);
  delay.disable();
  const held = (delay.max / 1e6).toFixed(1);
  const usual = (delay.percentile(99) / 1e6).toFixed(1);
  const judged = answers.filter(({ kind }) => kind === 'judged').length;
  return `${ms} ms, held up ${held} ms at most and ${usual} ms at p99, judged ${judged}`;
}

async function main(): Promise<void> {
  const ids = await runner.run(wt, [
    ...['rev-parse', 'HEAD', `HEAD~${commits}`],
  ]);
  if (!ids.ok) {
    throw new Error(ids.error.kind);
  }
  const [head = '', base = ''] = Buffer.from(ids.value).toString().split('\n');
  const read = await readChanges(runner, wt, { base, head });
  if (!read.ok) {
    throw new Error(read.error.kind);
  }
  const files = read.value
    .filter(
      ({ status, path: name }) =>
        status === 'modified' && /\.[mc]?[jt]sx?$/.test(name),
    )
    .slice(0, FILES);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-judge-'));
  const file = path.join(folder, 'comments.js');
  buildSync({
    entryPoints: [
      '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/thread',
    ],
    ...{ bundle: true, minify: true, platform: 'node', outfile: file },
  });
  const judge = createCommentJudge(runner, createCompilerThread(file));
  // The thread of the compiler does not keep a program alive that waits for it.
  const stays = setInterval(() => undefined, 60_000);
  try {
    await pause(500);
    const before = memory();
    const one = performance.now();
    await judge.judge(wt, files[0]!, signal);
    const first = Math.round(performance.now() - one);
    const loaded = memory();
    console.log(`files ${files.length}; the first one ${first} ms`);
    console.log(`all: ${await ask(judge, { base, head }, files)}`);
    console.log(`all again: ${await ask(judge, { base, head }, files)}`);
    const used = memory();
    judge.dispose();
    // The engine keeps freed pages for ten to twenty seconds.
    await pause(25_000);
    console.log(
      `memory in MB: ${before} before, ${loaded} with the compiler, ${used} after all files, ${memory()} once its thread has ended`,
    );
  } finally {
    clearInterval(stays);
    judge.dispose();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
