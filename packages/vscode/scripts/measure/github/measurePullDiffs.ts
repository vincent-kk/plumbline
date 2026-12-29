// Comparison of the diffs of real pull requests with GitHub's counts: the same fetch, base and
// diff as the extension, in a throwaway clone of cli/cli that is deleted at the end.
// Usage: pnpm run vscode measure:pull-diffs (--anonymous | --real | --rehearse) --step <step> [options]
//   --step ids                 whether the server gives a commit by its id; no token, no `gh`
//   --step diffs [--open 10] [--merged 10]
//                              that many of the latest open and of the stored merged ones
//   --step diffs --pulls 1,2   these pull requests
// `--anonymous` clones from github.com and asks api.github.com without a sign-in: no `gh`, no
// token. GitHub answers sixty such requests an hour, so it takes 40 pull requests at most and
// starts only when enough are left. `--real` does the same with the sign-in of `gh`: its step
// `diffs` runs `gh auth token` for github.com, so run it only when you mean to. `--rehearse`, alone
// or with `--anonymous`, uses a made repository, a fake `gh` and a fake server of this machine.
// It writes nothing outside a folder of its own under the temporary folder,
// which is removed also after Ctrl-C, and gives git no configuration, variable or home folder of
// the user. It prints its steps, numbers of pull requests and counts only.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  reviewAnswers,
  type ReviewedPull,
} from '#vscode/__tests__/extension/reviewAnswers';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import {
  createGitRunner,
  GIT_FETCH,
  type Result,
} from '@plumbline/core/tools/git';
import { startGit } from '@plumbline/core/src/tools/git/lib/process/startGit';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import {
  createGithubClient,
  type GithubFailure,
  type GithubRepository,
  type PullFacts,
} from '@plumbline/core/tools/github';
import { GITHUB_API } from '@plumbline/core/src/tools/github/constants/api';
import { openPullDiff } from '@plumbline/core/features/pull-request/diff';
import { fetchFailure } from '@plumbline/core/src/features/pull-request/diff/lib/fetch/fetchFailure';
import { abortOnSignals } from './abortOnSignals';
import { anonymousAnswers } from './anonymousAnswers';
import { createAnonymousPulls } from './anonymousPulls';
import { ownGh } from './ownGh';

const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'cli',
  repo: 'cli',
};
const ADDRESS = 'https://github.com/cli/cli.git';
const SAMPLE = 'scripts/verify/pr-rules/storedSample.json';
const REMOTE = 'origin';
/** The most pull requests one run asks about without a sign-in; GitHub answers 60 an hour. */
const ANONYMOUS_MAX = 40;

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const count = (name: string, fallback: string) => {
  const given = option(name, fallback);
  if (!/^\d+$/.test(given)) {
    throw new Error(`--${name} is a number`);
  }
  return Number(given);
};
const isRehearsal = process.argv.includes('--rehearse');
const isAnonymous = process.argv.includes('--anonymous');
if (process.argv.includes('--real') === (isRehearsal || isAnonymous)) {
  throw new Error('give one of --anonymous, --real and --rehearse');
}
const way = isRehearsal ? 'rehearsal' : isAnonymous ? 'anonymous' : 'real';
const step = option('step', '');
if (step !== 'ids' && step !== 'diffs') {
  throw new Error('--step is ids or diffs');
}

/** Aborted when the run is to end early, so that git stops and the folder is removed. */
const stopped = abortOnSignals();

/** Holds everything a run writes. */
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-pulls-'));

/** Variables beside `GIT_*` that could make git ask a program for a password. */
const ASKING = ['SSH_ASKPASS', 'SSH_ASKPASS_REQUIRE'];

/**
 * Nothing of the user, neither from files nor from variables, so that no credential helper, no
 * askpass program, no stored password of `~/.netrc` and no other repository or address is used.
 */
const environment = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.startsWith('GIT_') && !ASKING.includes(name),
    ),
  ),
  HOME: folder,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  // The check whether a commit is there must not bring it.
  GIT_NO_LAZY_FETCH: '1',
};

/** Runs a git command the extension does not have; a signal ends it with its helpers. */
async function git(args: readonly string[], cwd: string): Promise<string> {
  stopped.throwIfAborted();
  const ran = startGit({
    gitPath: 'git',
    argv: args,
    cwd,
    env: environment,
    signal: stopped,
  });
  const chunks: Buffer[] = [];
  ran.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
  const { exitCode } = await ran.ended;
  stopped.throwIfAborted();
  if (exitCode !== 0) {
    throw new Error(`git ${args[0]} exited ${exitCode}`);
  }
  return Buffer.concat(chunks).toString().trim();
}

/** Says where a run is, since a download can take long. */
const tellStep = (name: 'PULL_IDS' | 'PULL_DIFFS', text: string) =>
  console.log(`${name} step=${text}`);

/** The made repository and the fakes of a rehearsal; none starts for a real run. */
async function rehearsal() {
  const source = TestRepository.create();
  source.run(['config', 'uploadpack.allowFilter', 'true']);
  source.write('a.txt', 'one\n');
  const base = source.commit('Seed');
  const pulls = [1, 2].map((number): ReviewedPull => {
    source.run(['checkout', '-q', '-b', `work${number}`, base]);
    source.write(`new${number}.txt`, 'x\n');
    const head = source.commit(`Work ${number}`);
    source.run(['update-ref', `refs/pull/${number}/head`, head]);
    source.run(['checkout', '-q', 'main']);
    source.run(['branch', '-q', '-D', `work${number}`]);
    // The second one claims a file too many, so that a difference is seen as well.
    return { number, base, head, files: number, additions: 1, deletions: 0 };
  });
  const gh = fakeGh({ tokens: { 'github.com': 'made-up' } });
  gh.onPath();
  const server = await fakeGithub((request) =>
    isAnonymous
      ? anonymousAnswers(request, pulls)
      : (reviewAnswers(request, pulls) ?? { status: 404, body: {} }),
  );
  return {
    address: `file://${source.root}`,
    pulls: pulls.map(({ number }) => number),
    gh: gh.options(),
    addressesOf: () => server.addresses,
    dispose: () => {
      server.dispose();
      gh.dispose();
      source.dispose();
    },
  };
}
type Fakes = Awaited<ReturnType<typeof rehearsal>> | undefined;

const runner = createGitRunner({
  environment,
  processorCount: os.availableParallelism(),
});

/** What a fetch must leave as it was. */
const traces = async (root: string) =>
  JSON.stringify([
    await git(['for-each-ref'], root),
    fs.existsSync(path.join(root, '.git', 'FETCH_HEAD')),
  ]);

/** Clones without the files the filter names; nothing is checked out. */
async function cloneWithout(filter: string, fakes: Fakes): Promise<string> {
  const root = path.join(folder, 'clone');
  const options = ['--no-checkout', '--no-tags', '--single-branch'];
  const address = fakes?.address ?? ADDRESS;
  await git(
    ['clone', '-q', `--filter=${filter}`, ...options, address, root],
    folder,
  );
  return root;
}

const hasCommit = (root: string, id: string) =>
  git(['cat-file', '-e', `${id}^{commit}`], root).then(
    () => true,
    () => false,
  );

/** Finds the head of the newest pull request that a clone lacks. */
async function missingHead(root: string): Promise<string> {
  const listed = await git(['ls-remote', REMOTE, 'refs/pull/*/head'], root);
  const heads = listed
    .split('\n')
    .map((line) => /^([0-9a-f]+)\trefs\/pull\/(\d+)\/head$/.exec(line))
    .flatMap((found) =>
      found ? [{ id: found[1] ?? '', number: Number(found[2]) }] : [],
    )
    .sort((a, b) => b.number - a.number);
  for (const { id } of heads) {
    if (!(await hasCommit(root, id))) {
      return id;
    }
  }
  throw new Error('the clone has the head of every pull request');
}

/**
 * Fetches the head of one pull request by its id. The clone has the commits alone, which is
 * a tenth of what a shallow one would bring once the head's own history is asked for.
 */
async function tryIds(fakes: Fakes): Promise<void> {
  tellStep('PULL_IDS', 'cloning (commits only)');
  const root = await cloneWithout('tree:0', fakes);
  tellStep('PULL_IDS', 'choosing');
  const id = await missingHead(root);
  const before = await traces(root);
  tellStep('PULL_IDS', 'fetching');
  const started = performance.now();
  const fetched = await runner.run(
    { root },
    ['fetch', ...GIT_FETCH.pull, REMOTE, id],
    { userAction: true, signal: stopped },
  );
  stopped.throwIfAborted();
  const ms = performance.now() - started;
  const failure = fetched.ok ? 'none' : fetchFailure(fetched.error);
  const why = typeof failure === 'string' ? failure : failure.kind;
  const isThere = await hasCommit(root, id);
  const isUnchanged = (await traces(root)) === before;
  console.log(
    `PULL_IDS ${way} acceptsIds=${isThere} failure=${why} fetchMs=${ms.toFixed(0)} tracesUnchanged=${isUnchanged}`,
  );
}

/** Where the numbers and the facts of pull requests come from. */
interface PullSource {
  /** Throws when GitHub would not answer about so many. */
  requireLeft(pulls: number): Promise<void>;
  openNumbers(count: number): Promise<readonly number[]>;
  pullFacts(
    number: number,
  ): Promise<Result<PullFacts | undefined, GithubFailure>>;
  dispose(): void;
}

/** Asks with REST and without a sign-in. */
function withoutSignIn(fakes: Fakes): PullSource {
  const address = fakes?.addressesOf().rest ?? GITHUB_API.rest;
  const pulls = createAnonymousPulls(address, REPOSITORY, stopped);
  return {
    ...pulls,
    requireLeft: async (count) => {
      if (count > ANONYMOUS_MAX) {
        throw new Error(
          `without a sign-in this takes at most ${ANONYMOUS_MAX} pull requests, not ${count}`,
        );
      }
      // One more for the list of the open ones.
      await pulls.requireLeft(count + 1);
    },
    dispose: () => {},
  };
}

/** Asks as the extension does, with the sign-in of `gh`. */
function withSignIn(fakes: Fakes): PullSource {
  const client = createGithubClient({
    gh: fakes?.gh ?? ownGh(),
    ...(fakes && { addressesOf: fakes.addressesOf }),
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
  });
  return {
    requireLeft: async () => {},
    openNumbers: async (count) => {
      const listed = await client.pulls(
        REPOSITORY,
        { whose: 'all', state: 'open' },
        undefined,
        stopped,
      );
      stopped.throwIfAborted();
      if (!listed.ok) {
        throw new Error(`the list failed: ${listed.error.kind}`);
      }
      return listed.value.pulls.slice(0, count).map(({ number }) => number);
    },
    pullFacts: async (number) => {
      const opened = await client.openedPull(REPOSITORY, number, stopped);
      return opened.ok ? { ok: true, value: opened.value?.facts } : opened;
    },
    dispose: () => client.dispose(),
  };
}

/** Chooses the numbers: those given, or some open and some stored merged ones. */
async function numbersToCompare(
  source: PullSource,
  fakes: Fakes,
): Promise<readonly number[]> {
  const given = option('pulls', '');
  const numbers = given === '' ? [] : given.split(',').map(Number);
  const open = count('open', '10');
  const merged = count('merged', '10');
  await source.requireLeft(numbers.length || open + merged);
  if (numbers.length > 0 || fakes !== undefined) {
    return numbers.length > 0 ? numbers : (fakes?.pulls ?? []);
  }
  const sample = JSON.parse(fs.readFileSync(SAMPLE, 'utf8')) as {
    T: number[];
  }[];
  return [
    ...(open > 0 ? await source.openNumbers(open) : []),
    ...[...new Set(sample.flatMap(({ T }) => T))].slice(0, merged),
  ];
}

/** Opens each pull request as the extension does and prints both counts. */
async function compareDiffs(fakes: Fakes): Promise<void> {
  const source = (isAnonymous ? withoutSignIn : withSignIn)(fakes);
  const totals = { same: 0, different: 0, failed: 0 };
  try {
    tellStep('PULL_DIFFS', 'choosing');
    const numbers = await numbersToCompare(source, fakes);
    tellStep('PULL_DIFFS', 'cloning (without file contents)');
    const root = await cloneWithout('blob:none', fakes);
    const before = await traces(root);
    tellStep('PULL_DIFFS', `comparing (${numbers.length})`);
    for (const number of numbers) {
      stopped.throwIfAborted();
      const started = performance.now();
      const opened = await openPullDiff(
        runner,
        () => source.pullFacts(number),
        { wt: { root }, remote: REMOTE, repository: REPOSITORY, number },
        () => undefined,
        stopped,
      );
      stopped.throwIfAborted();
      const ms = (performance.now() - started).toFixed(0);
      const facts = opened.ok ? opened.value.facts : opened.facts;
      const state = facts?.state ?? 'unknown';
      if (!opened.ok) {
        totals.failed += 1;
        const { error } = opened;
        const why = error.kind === 'github' ? error.failure.kind : error.kind;
        console.log(`PULL ${number} ${state} failure=${why} ms=${ms}`);
        continue;
      }
      const { differs, files } = opened.value;
      totals[differs === undefined ? 'same' : 'different'] += 1;
      console.log(
        `PULL ${number} ${state} files=${files.length} ${differs === undefined ? 'same' : `different=${JSON.stringify(differs)}`} ms=${ms}`,
      );
    }
    const isUnchanged = (await traces(root)) === before;
    console.log(
      `PULL_DIFFS ${way} ${JSON.stringify(totals)} tracesUnchanged=${isUnchanged}`,
    );
  } finally {
    source.dispose();
  }
}

/** Runs the step; the fakes and the folder are removed after it, however it ends. */
async function main(): Promise<void> {
  const fakes = isRehearsal ? await rehearsal() : undefined;
  try {
    await (step === 'ids' ? tryIds : compareDiffs)(fakes);
  } finally {
    fakes?.dispose();
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main().catch((error: unknown) => {
  if (stopped.aborted) {
    return;
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
