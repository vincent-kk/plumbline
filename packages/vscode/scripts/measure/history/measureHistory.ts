// Measurement of the readers of `packages/core/src/tools/blame-engine/history` that a view waits for: the files of a
// commit, the commits of a line or of many, and a line before and after its commit. It prints numbers only: no path, title or name.
// Usage: pnpm run vscode measure:history --source <repository> [--commits 5000] [--samples 12]
// The source is only read: the measured repository is a `clone --no-hardlinks --bare` of it in a
// temporary folder, which is deleted at the end.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createGitRunner } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { readCommitFiles } from '@plumbline/core/src/tools/blame-engine/history/lib/readCommitFiles';
import { readLineDiff } from '@plumbline/core/src/tools/blame-engine/history/lib/readLineDiff';
import { readLineHistory } from '@plumbline/core/src/tools/blame-engine/history/lib/readLineHistory';

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};
const source = path.resolve(option('source'));
const newest = Number(option('commits', '5000'));
const samples = Number(option('samples', '12'));
/** What the lenses ask for. */
const LINE_LIMIT = 50;

const environment = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};
const runner = createGitRunner({
  environment,
  processorCount: 1,
  maxProcesses: 1,
});

/** Reads what the samples are chosen from; the readers themselves are what is measured. */
async function text(wt: RepoWorktree, args: string[]): Promise<string> {
  const output = await runner.run(wt, args, {});
  if (!output.ok) {
    throw new Error(`git ${args[0]}: ${output.error.kind}`);
  }
  return Buffer.from(output.value).toString('utf8');
}

/** Prints the middle, the slow end and the slowest of some times. */
const spread = (times: readonly number[]) => {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (part: number) =>
    (sorted[Math.floor((sorted.length - 1) * part)] ?? 0).toFixed(0);
  return `medianMs=${at(0.5)} p90Ms=${at(0.9)} maxMs=${at(1)}`;
};

/** Takes items spread evenly over a list. */
const evenly = <T>(list: readonly T[], count: number) =>
  Array.from(
    { length: Math.min(count, list.length) },
    (_, at) =>
      list[Math.floor((at * list.length) / Math.min(count, list.length))]!,
  );

async function main(): Promise<void> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-history-'));
  try {
    const root = path.join(folder, 'clone.git');
    const cloned = spawnSync(
      'git',
      ['clone', '-q', '--no-hardlinks', '--bare', source, root],
      { env: environment },
    );
    if (cloned.status !== 0) {
      throw new Error(`git clone exited ${cloned.status}`);
    }
    const wt = { root, gitDir: root, commonDir: root, partialClone: false };
    const listed = await text(wt, [
      ...['log', `-n${newest}`, '--no-renames', '--name-only', '-z'],
      ...['--diff-merges=first-parent', '--format=%x01%H'],
    ]);
    const changes = listed
      .split('\x01')
      .slice(1)
      .map((entry) => {
        const [commit = '', ...paths] = entry.split('\0');
        const names = paths.map((name) => name.replace(/^\n/, ''));
        return { commit, paths: names.filter((name) => name !== '') };
      });
    const bySize = [...changes].sort((a, b) => b.paths.length - a.paths.length);
    for (const [name, chosen] of [
      ['spread', evenly(changes, samples)],
      ['largest', bySize.slice(0, samples)],
    ] as const) {
      const [times, nameTimes]: [number[], number[]] = [[], []];
      let [most, others] = [0, 0];
      for (const { commit } of chosen) {
        const lists: string[] = [];
        for (const countsLines of [true, false]) {
          const started = performance.now();
          const list = await readCommitFiles(runner, wt, commit, Infinity, {
            countsLines,
          });
          (countsLines ? times : nameTimes).push(performance.now() - started);
          most = Math.max(most, list.ok ? list.value.total : 0);
          lists.push(
            JSON.stringify(list, (key, value: unknown) =>
              ['additions', 'deletions', 'isUncounted'].includes(key)
                ? undefined
                : value,
            ),
          );
        }
        others += lists[0] === lists[1] ? 0 : 1;
      }
      console.log(
        `COMMIT_FILES sample=${name} commits=${times.length} mostFiles=${most} ${spread(times)} withoutLines: ${spread(nameTimes)} otherLists=${others}`,
      );
    }
    const often = new Map<string, number>();
    changes
      .flatMap(({ paths }) => paths)
      .forEach((name) => often.set(name, (often.get(name) ?? 0) + 1));
    const [head = ''] = [changes[0]?.commit];
    const there = new Set(
      (await text(wt, ['ls-tree', '-r', '-z', '--name-only', head])).split(
        '\0',
      ),
    );
    const files = [...often]
      .filter(([name]) => there.has(name))
      .sort((a, b) => b[1] - a[1])
      .slice(0, samples);
    // One line at three places of a file, and as many as a function has.
    for (const [place, height] of [
      ...([
        [0.1, 1],
        [0.5, 1],
        [0.9, 1],
        [0.5, 40],
        [0.5, 400],
      ] as const),
    ]) {
      const times: number[] = [];
      /** When the first commit was there. */
      const firstTimes: number[] = [];
      const diffTimes: number[] = [];
      const counts: number[] = [];
      let failed = 0;
      for (const [name] of files) {
        const content = await text(wt, ['cat-file', 'blob', `${head}:${name}`]);
        const lines = content.split('\n').length - 1;
        const line = Math.max(1, Math.ceil(lines * place));
        const lastLine = Math.min(lines, line + height - 1);
        const started = performance.now();
        let first: number | undefined;
        const history = await readLineHistory(
          ...([runner, wt] as const),
          { commit: head, path: Buffer.from(name), line, lastLine },
          LINE_LIMIT,
          { onEntries: () => (first ??= performance.now() - started) },
        );
        times.push(performance.now() - started);
        firstTimes.push(first ?? performance.now() - started);
        failed += history.ok ? 0 : 1;
        counts.push(history.ok ? history.value.entries.length : 0);
        const [newestChange] = history.ok ? history.value.entries : [];
        const { path: at, line: own, previous } = newestChange ?? {};
        if (newestChange && at && own && previous) {
          const diffStarted = performance.now();
          await readLineDiff(runner, wt, {
            commit: newestChange.commit,
            path: Buffer.from(at),
            line: own,
            previous: {
              commit: previous.commit,
              path: Buffer.from(previous.path),
            },
          });
          diffTimes.push(performance.now() - diffStarted);
        }
      }
      console.log(
        `LINE_HISTORY at=${place} lines=${height} files=${files.length} changesOfFiles=${files.at(-1)?.[1] ?? 0}-${files[0]?.[1] ?? 0} ${spread(times)} first: ${spread(firstTimes)} entries=${Math.min(...counts)}-${Math.max(...counts)} failed=${failed}`,
      );
      console.log(
        `LINE_DIFF at=${place} lines=${diffTimes.length} ${spread(diffTimes)}`,
      );
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
