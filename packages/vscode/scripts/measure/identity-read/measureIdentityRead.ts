// Measurement of names and summaries: the cost of reading author names and commit summaries when they are shown instead of cached.
// Every measured git process goes through the invocation layer of packages/core/src/tools/git. The setup steps
// (`clone` and writing `mailmap.file`) are the one exception: the layer does not offer
// them (card git-10), so setupGit starts git directly for those.
// Usage: node scripts/measure/runMeasure.mjs scripts/measure/identity-read/measureIdentityRead.ts \
//          --source <repository> --work <scratch folder> [--runs 30]
// The source repository is only read: each state is a `clone --no-hardlinks --bare` copy.
// The copies stay in the scratch folder, and a mailmap with the addresses of the authors beside them: delete them afterwards.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createGitRunner } from '@plumbline/core/tools/git';
import type { RunOptions } from '@plumbline/core/src/tools/git/types/gitRunner';

type GraphState = 'none' | 'graph' | 'bloom';
type Command = 'log' | 'cat-file';

/** The lines of an update of the visible range, which is to take 50 ms at the median. */
const VISIBLE_LINES = 443;
const SAMPLE_SIZES = [1, 25, 100, 'all'] as const;

const args = new Map<string, string>();
for (let index = 2; index < process.argv.length; index += 2) {
  args.set(process.argv[index]!.replace(/^--/, ''), process.argv[index + 1]!);
}
const source = path.resolve(args.get('source') ?? '');
const work = path.resolve(args.get('work') ?? '');
const runs = Number(args.get('runs') ?? 30);
if (
  !fs.existsSync(path.join(source, '.git')) &&
  !fs.existsSync(path.join(source, 'HEAD'))
) {
  throw new Error(`--source ${source} is not a git repository`);
}
fs.mkdirSync(work, { recursive: true });

const runner = createGitRunner({
  environment: {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  },
  processorCount: 1,
  maxProcesses: 1,
});

/** Runs git and returns stdout, throwing on failure (measurement code, not product code). */
async function git(
  root: string,
  gitArgs: string[],
  options: RunOptions = {},
): Promise<Buffer> {
  const result = await runner.run({ root }, gitArgs, options);
  if (!result.ok) {
    throw new Error(
      `git ${gitArgs.join(' ')} in ${root}: ${JSON.stringify(result.error)}`,
    );
  }
  return Buffer.from(result.value);
}

/**
 * Runs a setup step outside the invocation layer (clone, configuration write), with the
 * global and system configuration switched off. Throws on failure.
 */
function setupGit(cwd: string, gitArgs: string[]): void {
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  const result = spawnSync('git', gitArgs, { cwd, env });
  if (result.status !== 0) {
    throw new Error(
      `setup git ${gitArgs.join(' ')}: ${result.stderr.toString()}`,
    );
  }
}

/** Makes one bare copy per commit-graph state; the source is never written. */
async function prepareClones(): Promise<Record<GraphState, string>> {
  const clones = {} as Record<GraphState, string>;
  for (const state of ['none', 'graph', 'bloom'] as const) {
    const target = path.join(work, `source-${state}.git`);
    if (!fs.existsSync(target)) {
      const started = performance.now();
      setupGit(work, [
        'clone',
        '-q',
        '--no-hardlinks',
        '--bare',
        source,
        target,
      ]);
      fs.rmSync(path.join(target, 'objects', 'info', 'commit-graph'), {
        force: true,
      });
      fs.rmSync(path.join(target, 'objects', 'info', 'commit-graphs'), {
        recursive: true,
        force: true,
      });
      if (state !== 'none') {
        const write = [
          'commit-graph',
          'write',
          '--reachable',
          ...(state === 'bloom' ? ['--changed-paths'] : []),
        ];
        await git(target, write, { userAction: true });
      }
      console.error(
        `prepared ${state} in ${Math.round(performance.now() - started)} ms`,
      );
    }
    clones[state] = target;
  }
  return clones;
}

/** Picks the most often changed file whose blame has at least 100 distinct commits. */
async function chooseFile(
  root: string,
): Promise<{ file: string; lineCommits: string[] }> {
  const changed = (
    await git(root, [
      'log',
      '--format=',
      '--name-only',
      '--no-renames',
      '-z',
      'HEAD',
    ])
  )
    .toString()
    .split('\0');
  const present = new Set(
    (await git(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD']))
      .toString()
      .split('\0'),
  );
  const counts = new Map<string, number>();
  for (const name of changed
    .map((entry) => entry.replace(/^\n+/, ''))
    .filter((entry) => present.has(entry))) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const candidates = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);
  for (const [file] of candidates) {
    const porcelain = (
      await git(root, ['blame', '--porcelain', 'HEAD', '--', file])
    ).toString('latin1');
    const lineCommits: string[] = [];
    for (const line of porcelain.split('\n')) {
      const header = /^([0-9a-f]{40}) \d+ \d+(?: \d+)?$/.exec(line);
      if (header !== null) {
        lineCommits.push(header[1]!);
      }
    }
    if (new Set(lineCommits).size >= 100) {
      return { file, lineCommits };
    }
  }
  throw new Error(
    'no file among the 25 most changed has 100 distinct blame commits',
  );
}

/** Distinct commits in order of first appearance. */
function distinct(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/** Writes a mailmap with one entry per author address, renaming every author. */
async function writeMailmap(root: string): Promise<string> {
  const authors = (
    await git(root, ['log', '--no-mailmap', '--format=%an%x00%ae', 'HEAD'])
  )
    .toString()
    .split('\n')
    .filter(Boolean);
  const emails = distinct(authors.map((line) => line.split('\0')[1]!));
  const file = path.join(work, 'measure.mailmap');
  fs.writeFileSync(
    file,
    emails
      .map((email, index) => `Mapped Author ${index} <${email}>\n`)
      .join(''),
  );
  return file;
}

/** One timed read: spawn git, read every requested commit, parse name and summary. */
async function readIdentities(
  root: string,
  command: Command,
  mailmap: boolean,
  commits: readonly string[],
): Promise<Map<string, { name: string; summary: string }>> {
  const stdin = Buffer.from(`${commits.join('\n')}\n`);
  const found = new Map<string, { name: string; summary: string }>();
  if (command === 'log') {
    const format = `--format=%H%x00${mailmap ? '%aN%x00%aE' : '%an%x00%ae'}%x00%at%x00%s`;
    const output = await git(
      root,
      [
        'log',
        '--no-walk=unsorted',
        mailmap ? '--use-mailmap' : '--no-mailmap',
        '--encoding=UTF-8',
        format,
        '--stdin',
      ],
      { stdin },
    );
    for (const line of output.toString('utf8').split('\n')) {
      const [sha, name, , , summary] = line.split('\0');
      if (sha !== undefined && name !== undefined) {
        found.set(sha, { name, summary: summary ?? '' });
      }
    }
    return found;
  }
  const output = await git(
    root,
    ['cat-file', '--batch', ...(mailmap ? ['--use-mailmap'] : [])],
    { stdin },
  );
  let offset = 0;
  while (offset < output.length) {
    const headerEnd = output.indexOf(10, offset);
    const [sha, , size] = output
      .subarray(offset, headerEnd)
      .toString()
      .split(' ');
    const body = output
      .subarray(headerEnd + 1, headerEnd + 1 + Number(size))
      .toString('utf8');
    const author = /^author (.*) <[^>]*> \d+ [+-]\d{4}$/m.exec(body)?.[1] ?? '';
    const summary = body.slice(body.indexOf('\n\n') + 2).split('\n')[0] ?? '';
    found.set(sha!, { name: author, summary });
    offset = headerEnd + 1 + Number(size) + 1;
  }
  return found;
}

/** Median and 90th percentile of a sample, in milliseconds. */
function summarize(samples: readonly number[]): {
  median: number;
  p90: number;
} {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  return { median: at(0.5), p90: at(0.9) };
}

/** Prepares the copies, runs every condition and prints the summary table. */
async function main(): Promise<void> {
  const clones = await prepareClones();
  const { file, lineCommits } = await chooseFile(clones.bloom);
  const unique = distinct(lineCommits);
  const windows: number[] = [];
  for (let start = 0; start < lineCommits.length; start += VISIBLE_LINES) {
    windows.push(new Set(lineCommits.slice(start, start + VISIBLE_LINES)).size);
  }
  const mailmapFile = await writeMailmap(clones.bloom);
  for (const root of Object.values(clones)) {
    setupGit(root, ['config', 'mailmap.file', mailmapFile]);
  }

  const raw: Array<Record<string, unknown>> = [];
  const rows: string[] = [];
  for (const state of ['none', 'graph', 'bloom'] as const) {
    for (const command of ['log', 'cat-file'] as const) {
      for (const mailmap of [false, true]) {
        for (const size of SAMPLE_SIZES) {
          const commits = size === 'all' ? unique : unique.slice(0, size);
          await readIdentities(clones[state], command, mailmap, commits);
          const first: number[] = [];
          const memory: number[] = [];
          let identities = new Map<string, { name: string; summary: string }>();
          for (let run = 0; run < runs; run += 1) {
            const started = performance.now();
            identities = await readIdentities(
              clones[state],
              command,
              mailmap,
              commits,
            );
            first.push(performance.now() - started);
            const lookupStarted = performance.now();
            let hits = 0;
            for (const sha of commits) {
              hits += identities.has(sha) ? 1 : 0;
            }
            memory.push(performance.now() - lookupStarted);
            if (hits !== commits.length) {
              throw new Error(
                `${command} returned ${hits} of ${commits.length} commits`,
              );
            }
          }
          const read = summarize(first);
          const hit = summarize(memory);
          raw.push({
            state,
            command,
            mailmap,
            commits: commits.length,
            first,
            memory,
          });
          rows.push(
            `| ${state} | ${command} | ${mailmap ? 'yes' : 'no'} | ${commits.length} | ${read.median.toFixed(1)} | ${read.p90.toFixed(1)} | ${(hit.median * 1000).toFixed(1)} |`,
          );
        }
      }
    }
  }

  const rawFile = path.join(work, 'identity-read-raw.json');
  fs.writeFileSync(
    rawFile,
    JSON.stringify(
      {
        file,
        lines: lineCommits.length,
        uniqueCommits: unique.length,
        windows,
        runs,
        host: os.cpus()[0]?.model,
        raw,
      },
      null,
      1,
    ),
  );
  const windowSorted = [...windows].sort((a, b) => a - b);
  console.log(
    `file ${file}: ${lineCommits.length} lines, ${unique.length} distinct commits`,
  );
  console.log(
    `distinct commits per ${VISIBLE_LINES}-line window: median ${windowSorted[Math.floor(windowSorted.length / 2)]}, max ${windowSorted.at(-1)}, windows ${windows.length}`,
  );
  console.log(
    `mailmap entries: ${fs.readFileSync(mailmapFile, 'utf8').split('\n').filter(Boolean).length}`,
  );
  console.log(
    `runs per condition: ${runs} (after one warm-up run); raw data: ${rawFile}`,
  );
  console.log(
    '| commit-graph | command | mailmap | commits | read median ms | read p90 ms | memory-map median µs |',
  );
  console.log('|---|---|---|---|---|---|---|');
  for (const row of rows) {
    console.log(row);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
