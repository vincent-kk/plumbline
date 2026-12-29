// Measurement of whole-file blame's one extra read (card bl-5):
// the time to read the names and times of every commit of a file in one `log` call, and
// to sort the lines into age bands. It measures one real file, and then tables whose
// lines each have a commit of their own, taken from the newest commits of the same
// repository, for files with more commits than the real one. Every measured git process
// goes through the src/ modules; the setup clone starts git directly,
// because the layer clones nothing.
// Usage: node scripts/measure/runMeasure.mjs scripts/measure/file-times/measureFileTimes.ts \
//          --source <repository> --file <path> --work <scratch folder>
//          [--commits 12000,20000] [--runs 10]
// The source is only read: it is copied with `clone --no-hardlinks --bare`, and the copy
// is deleted at the end.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  createCommitInfoReader,
  type FileBlame,
} from '@plumbline/core/tools/blame-engine';
import { runStreamedBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runStreamedBlame';
import { blameOptionsFor } from '@plumbline/core/src/tools/blame-engine/lib/options/blameOptionsFor';
import { createGitRunner, type GitRunner } from '@plumbline/core/tools/git';
import { fileBlameBands } from '#vscode/features/blame/lib/fileBlame/fileBlameBands';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** The default options: `-w -M` and no ignore file. */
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
const work = path.resolve(option('work'));
const runs = Number(option('runs', '10'));
const environment = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

/** Starts the setup clone outside the invocation layer. */
function setupClone(target: string): void {
  const result = spawnSync(
    'git',
    [
      'clone',
      '-q',
      '--no-hardlinks',
      '--bare',
      path.resolve(option('source')),
      target,
    ],
    { env: environment },
  );
  if (result.status !== 0) {
    throw new Error(`setup clone: ${result.stderr.toString()}`);
  }
}

const median = (values: number[]) =>
  values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Reads all commits of a table `runs` times, each with an empty memory, and prints a row. */
async function measure(
  label: string,
  runner: GitRunner,
  wt: RepoWorktree,
  blame: FileBlame,
): Promise<void> {
  const commits = [...new Set(blame.groups.map((group) => group.commit))];
  const reads: number[] = [];
  const bands: number[] = [];
  for (let i = 0; i < runs; i++) {
    const reader = createCommitInfoReader(runner);
    const before = performance.now();
    const infos = await reader.read(wt, commits);
    const read = performance.now();
    if (!infos.ok || infos.value.size !== commits.length) {
      throw new Error('the read did not answer every commit');
    }
    fileBlameBands(blame, infos.value, Date.now() / 1000);
    reads.push(read - before);
    bands.push(performance.now() - read);
  }
  console.log(
    `| ${label} | ${blame.lineCount} | ${commits.length} | ${median(reads).toFixed(1)} | ${Math.max(...reads).toFixed(1)} | ${median(bands).toFixed(1)} |`,
  );
}

async function main(): Promise<void> {
  fs.mkdirSync(work, { recursive: true });
  const root = fs.mkdtempSync(path.join(work, 'file-times-'));
  try {
    const clone = path.join(root, 'source.git');
    setupClone(clone);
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
    const counts = option('commits', '12000,20000').split(',').map(Number);
    const listed = await runner.run(wt, [
      'log',
      '--format=%H',
      `--max-count=${Math.max(...counts)}`,
      'HEAD',
    ]);
    if (!listed.ok) {
      throw new Error(`log: ${JSON.stringify(listed.error)}`);
    }
    const ids = Buffer.from(listed.value).toString().trim().split('\n');
    const file = option('file');
    const started = performance.now();
    const run = await runStreamedBlame(
      runner,
      wt,
      Buffer.from(file),
      ids[0]!,
      OPTIONS,
      {},
    );
    if (!run.ok) {
      throw new Error(`blame: ${JSON.stringify(run.error)}`);
    }
    console.log(
      `blame of ${file}: ${(performance.now() - started).toFixed(0)} ms`,
    );
    console.log(
      '| table | lines | commits | read median ms | read max ms | bands median ms |\n|---|---|---|---|---|---|',
    );
    await measure(file, runner, wt, run.value.blame);
    for (const count of counts) {
      await measure(`newest ${count}`, runner, wt, {
        lineCount: count,
        groups: ids.slice(0, count).map((commit, i) => ({
          commit,
          origLine: i + 1,
          finalLine: i + 1,
          count: 1,
        })),
      });
    }
    console.log('FILE_TIMES_OK');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

void main();
