// Replays the stored sample of card prt-12 against the
// local rules, without a network: 100 random commits off the main line of cli/cli and two
// strata of 20 where the variants of the rule disagree. The commits and GitHub's stored
// answers are in storedSample.json beside this file.
// Usage: pnpm run vscode verify:pr-rules --source <clone of cli/cli> --work <scratch folder>
// The source is only read: it is copied with `clone --no-hardlinks --bare`, and the copy is
// deleted at the end. Prints PR_RULES_OK when every bound holds and every commit gets the
// answer that is stored with it.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createGitRunner } from '@plumbline/core/tools/git';
import { createLocalRules } from '@plumbline/core/src/tools/pr-trace/lib/rules/createLocalRules';
import type { LocalAnswer } from '@plumbline/core/src/tools/pr-trace/types/localAnswer';

/** The commit of cli/cli the sample was taken at. */
const BASE = 'c74e78b8edd6d50cc41e4db2be4865513e43ee9b';

/** The rows of the sample: `L3g` holds the stored answer of the local rules, and `T` GitHub's merged pull requests. */
const REFERENCE = 'scripts/verify/pr-rules/storedSample.json';

/** The bounds of card prt-12, by the start of the set's name. */
const BOUNDS = [
  { set: 'random 100', size: 100, correct: 91, wrong: 3, withoutPr: 6 },
  { set: 'guard accepts', size: 20, correct: 20, wrong: 0, withoutPr: 0 },
  { set: 'guard refuses', size: 20, correct: 20, wrong: 0, withoutPr: 0 },
];

interface ReferenceRow {
  readonly set: string;
  readonly sha: string;
  readonly T: readonly number[];
  readonly L3g: number | null;
  readonly L3gFlag: string | null;
}

const option = (name: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return path.resolve(value);
};

/** The words of the sample for the notes of an answer. */
const flagOf = (answer: LocalAnswer | undefined) =>
  answer?.note === 'guard-refused'
    ? 'unconfirmed (guard refused)'
    : (answer?.note ?? null);

const environment = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

/** Copies the source, applies the rules and prints the summary. */
async function main(): Promise<void> {
  const rows: ReferenceRow[] = JSON.parse(fs.readFileSync(REFERENCE, 'utf8'));
  const source = option('source');
  const work = option('work');
  fs.mkdirSync(work, { recursive: true });
  const folder = fs.mkdtempSync(path.join(work, 'pr-rules-'));
  try {
    const clone = path.join(folder, 'sample.git');
    const copied = spawnSync(
      'git',
      ['clone', '-q', '--no-hardlinks', '--bare', source, clone],
      { env: environment },
    );
    if (copied.status !== 0) {
      throw new Error(`clone: ${copied.stderr.toString()}`);
    }
    const runner = createGitRunner({
      environment,
      processorCount: os.availableParallelism(),
    });
    const wt = {
      root: clone,
      gitDir: clone,
      commonDir: clone,
      partialClone: false,
    };
    const answers = new Map<string, LocalAnswer | undefined>();
    const started = performance.now();
    const result = await createLocalRules(runner).apply(
      wt,
      [...new Set(rows.map((row) => row.sha))],
      {
        base: BASE,
        repository: {
          host: 'github.com',
          kind: 'github',
          owner: 'cli',
          repo: 'cli',
        },
      },
      (commit, answer) => answers.set(commit, answer),
    );
    if (!result.ok) {
      throw new Error(`rules: ${JSON.stringify(result.error)}`);
    }
    const sets = BOUNDS.map((bound) => {
      const own = rows.filter((row) => row.set.startsWith(bound.set));
      const answered = own.filter((row) => answers.get(row.sha) !== undefined);
      const isRight = (row: ReferenceRow) =>
        row.T.includes(answers.get(row.sha)?.number ?? 0);
      const correct = answered.filter(isRight).length;
      const withoutPr = answered.filter((row) => row.T.length === 0).length;
      const wrong = answered.length - correct - withoutPr;
      const holds =
        own.length === bound.size &&
        correct >= bound.correct &&
        wrong <= bound.wrong &&
        withoutPr <= bound.withoutPr;
      return {
        set: bound.set,
        rows: own.length,
        correct,
        wrong,
        withoutPr,
        holds,
      };
    });
    const unlikeReference = rows
      .filter(
        (row) =>
          (answers.get(row.sha)?.number ?? null) !== row.L3g ||
          flagOf(answers.get(row.sha)) !== row.L3gFlag,
      )
      .map((row) => row.sha);
    const seconds = Math.round((performance.now() - started) / 100) / 10;
    console.log(JSON.stringify({ sets, unlikeReference, seconds }, null, 2));
    if (sets.every((set) => set.holds) && unlikeReference.length === 0) {
      console.log('PR_RULES_OK');
    } else {
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

void main();
