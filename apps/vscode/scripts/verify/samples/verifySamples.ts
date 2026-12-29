// The slow sample of real files (card bl-12):
// (a) two blame outputs of one key are equal once the four identity line kinds are
// removed, (b) the first-parent rule's "unchanged" predictions are never wrong, and
// (c) a streamed table, coalesced, encodes to the bytes of the porcelain table of the
// same file (card bl-7), so storing either gives one entry.
// Measured calls go through the src/ modules and the git invocation layer; the setup
// clone is the one exception and starts git directly, because the layer clones nothing.
// Usage: node scripts/measure/runMeasure.mjs scripts/verify/samples/verifySamples.ts \
//          --source <repository> --work <scratch folder>
// The source is only read: it is copied with `clone --no-hardlinks --bare`, and the copy
// is deleted at the end. Prints SAMPLES_OK when the three checks find nothing wrong.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runBlame';
import { runStreamedBlame } from '@plumbline/core/src/tools/blame-engine/lib/engine/runStreamedBlame';
import { encodeEntry } from '@plumbline/core/src/tools/blame-engine/lib/entry/encodeEntry';
import { blameOptionsFor } from '@plumbline/core/src/tools/blame-engine/lib/options/blameOptionsFor';
import { createGitRunner, type GitRunner } from '@plumbline/core/tools/git';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import { readLastChange } from '@plumbline/core/src/tools/key-memory/lib/key/readLastChange';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { mulberry32, sample, SEED } from './seededSample';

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
const SIZES = {
  commits: Number(option('commits', '20')),
  files: Number(option('files', '150')),
  pairsPerKey: 3,
  pairs: Number(option('pairs', '300')),
  moves: Number(option('moves', '12')),
  maxStep: 20,
  maxFileBytes: 100_000,
};
const IDENTITY_LINE = /^(author|author-mail|committer|committer-mail) /;

/** Starts a setup step outside the invocation layer, with no global or system configuration. */
function setupGit(cwd: string, args: string[]): void {
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  const result = spawnSync('git', args, { cwd, env });
  if (result.status !== 0) {
    throw new Error(`setup git ${args.join(' ')}: ${result.stderr.toString()}`);
  }
}

/** Counts `rev-list -1` calls, the key lookups a memory could not answer itself. */
function countLookups(runner: GitRunner): {
  runner: GitRunner;
  count: () => number;
} {
  let lookups = 0;
  return {
    count: () => lookups,
    runner: {
      ...runner,
      run: (wt, args, options) => {
        lookups += args[0] === 'rev-list' && args[1] === '-1' ? 1 : 0;
        return runner.run(wt, args, options);
      },
    },
  };
}

fs.mkdirSync(work, { recursive: true });
const clone = path.join(work, 'sample.git');
fs.rmSync(clone, { recursive: true, force: true });
setupGit(work, ['clone', '-q', '--no-hardlinks', '--bare', source, clone]);
const runner = createGitRunner({
  environment: {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  },
  processorCount: os.availableParallelism(),
});
const wt: RepoWorktree = {
  root: clone,
  gitDir: clone,
  commonDir: clone,
  partialClone: false,
};
const git = async (args: string[]) => {
  const result = await runner.run(wt, args, { background: true });
  if (!result.ok) {
    throw new Error(
      `git ${args.slice(0, 3).join(' ')}: ${JSON.stringify(result.error)}`,
    );
  }
  return Buffer.from(result.value);
};
const lastChange = async (
  memoryRunner: GitRunner,
  head: string,
  file: string,
) => {
  const found = await readLastChange(memoryRunner, wt, head, Buffer.from(file));
  return found.ok ? found.value : found.error.kind;
};

/** Runs both checks and prints the summary; sets a failing exit code when either finds a case. */
async function main(): Promise<void> {
  try {
    const started = performance.now();
    const random = mulberry32(SEED);
    const chain = (await git(['rev-list', '--first-parent', 'HEAD']))
      .toString()
      .trim()
      .split('\n');
    const listing = (
      await git([
        'ls-tree',
        '-r',
        '-z',
        '--format=%(objectmode) %(objectsize) %(path)',
        'HEAD',
      ])
    ).toString();
    const candidates = listing
      .split('\0')
      .map((entry) => /^(100644|100755) (\d+) (.+)$/.exec(entry))
      .filter(
        (match): match is RegExpExecArray =>
          match !== null &&
          Number(match[2]) > 0 &&
          Number(match[2]) <= SIZES.maxFileBytes,
      )
      .map((match) => match[3]!);
    const commits = sample(chain, SIZES.commits, random);
    const files = sample(candidates, SIZES.files, random);

    // (a) Pairs of commits that give a file the same last changing commit.
    const groups: Array<{ file: string; commits: string[] }> = [];
    for (const file of files) {
      const byKey = new Map<string, string[]>();
      const keys = await Promise.all(
        commits.map((head) => lastChange(runner, head, file)),
      );
      keys.forEach((key, i) => {
        if (/^[0-9a-f]{40,64}$/.test(key)) {
          byKey.set(key, [...(byKey.get(key) ?? []), commits[i]!]);
        }
      });
      for (const same of byKey.values()) {
        if (same.length >= 2) {
          groups.push({ file, commits: same });
        }
      }
    }
    const candidatesPairs = groups.flatMap(({ file, commits: same }) => {
      const pairs = same.flatMap((a, i) =>
        same.slice(i + 1).map((b) => ({ file, a, b })),
      );
      return sample(pairs, SIZES.pairsPerKey, random);
    });
    const pairs = sample(candidatesPairs, SIZES.pairs, random);
    const stripped = async (head: string, file: string) =>
      (await git(['blame', '--porcelain', ...OPTIONS.args, head, '--', file]))
        .toString('latin1')
        .split('\n')
        .filter((line) => !IDENTITY_LINE.test(line))
        .join('\n');
    const mismatches: Array<{ file: string; a: string; b: string }> = [];
    let rawEqual = 0;
    await Promise.all(
      pairs.map(async (pair) => {
        const [a, b] = await Promise.all([
          stripped(pair.a, pair.file),
          stripped(pair.b, pair.file),
        ]);
        if (a !== b) {
          mismatches.push(pair);
        }
        rawEqual += a === b ? 1 : 0;
      }),
    );

    // (b) HEAD moves along the first-parent chain: every kept answer must equal a fresh lookup.
    const moves = sample(
      chain
        .slice(0, chain.length - SIZES.maxStep - 1)
        .map((to, i) => ({ to, i })),
      SIZES.moves,
      random,
    ).map(({ to, i }) => ({
      from: chain[i + 1 + Math.floor(random() * SIZES.maxStep)]!,
      to,
    }));
    let kept = 0;
    let wrong = 0;
    const wrongCases: Array<{ file: string; from: string; to: string }> = [];
    for (const move of moves) {
      const counted = countLookups(runner);
      const memory = createKeyMemory(counted.runner);
      await Promise.all(
        files.map((file) =>
          memory.keyFor(wt, Buffer.from(file), move.from, '-w -M'),
        ),
      );
      const before = counted.count();
      const answers = await Promise.all(
        files.map(async (file) => {
          const key = await memory.keyFor(
            wt,
            Buffer.from(file),
            move.to,
            '-w -M',
          );
          return key.ok ? key.value.commit : key.error.kind;
        }),
      );
      kept += files.length - (counted.count() - before);
      const truth = await Promise.all(
        files.map((file) => lastChange(runner, move.to, file)),
      );
      truth.forEach((expected, i) => {
        if (answers[i] !== expected) {
          wrong += 1;
          wrongCases.push({ file: files[i]!, ...move });
        }
      });
    }

    // (c) The streamed table, coalesced, encodes to the bytes of the porcelain table.
    const head = chain[0]!;
    const streamDifferent: string[] = [];
    let streamCompared = 0;
    let streamCoalesced = 0;
    await Promise.all(
      files.map(async (file) => {
        const name = Buffer.from(file);
        let arrived = 0;
        const [streamed, porcelain] = await Promise.all([
          runStreamedBlame(runner, wt, name, head, OPTIONS, {
            onGroups: (groups) => (arrived += groups.length),
          }),
          runBlame(runner, wt, name, head, OPTIONS),
        ]);
        if (!streamed.ok || !porcelain.ok) {
          return;
        }
        streamCompared += 1;
        streamCoalesced += arrived > streamed.value.blame.groups.length ? 1 : 0;
        const width = head.length / 2;
        const a = encodeEntry(streamed.value.blame, width);
        const b = encodeEntry(porcelain.value.blame, width);
        if (a === undefined || b === undefined || !Buffer.from(a).equals(b)) {
          streamDifferent.push(file);
        }
      }),
    );

    const summary = {
      seed: SEED,
      sizes: SIZES,
      firstParentCommits: chain.length,
      candidateFiles: candidates.length,
      sameKeyGroups: groups.length,
      pairsCompared: pairs.length,
      pairsEqual: rawEqual,
      mismatches,
      moves: moves.length,
      keptPredictions: kept,
      wrongAnswers: wrong,
      wrongCases,
      streamFilesCompared: streamCompared,
      streamFilesCoalesced: streamCoalesced,
      streamFilesDifferent: streamDifferent,
      seconds: Math.round((performance.now() - started) / 100) / 10,
    };
    fs.writeFileSync(
      path.join(work, 'samples-raw.json'),
      JSON.stringify({ ...summary, pairs, moves }, null, 2),
    );
    console.log(JSON.stringify(summary, null, 2));
    if (
      mismatches.length === 0 &&
      wrong === 0 &&
      pairs.length > 0 &&
      kept > 0 &&
      streamDifferent.length === 0 &&
      streamCompared > 0
    ) {
      console.log('SAMPLES_OK');
    } else {
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(clone, { recursive: true, force: true });
  }
}

void main();
