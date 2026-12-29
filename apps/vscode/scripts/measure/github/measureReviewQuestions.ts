// Measurement of the questions of the reviewer against github.com: the same client, requests and token as the extension.
// Usage: pnpm run vscode measure:review-questions (--real | --rehearse) [--repository cli/cli] [--pull <number>] [--rounds 7]
// Each round asks every question once, one after another: the second page of the list, which is
// the list alone, the first page with the numbers of the other lists,
// the marks of its rows whole and each part of them alone, and a pull request that is opened. Without `--pull` the
// newest one of the list is opened. It prints the times of each, and at the end one line with all medians.
// `--real` runs `gh auth token` for github.com and asks github.com, so run it only when you mean to; it only reads.
// `--rehearse` uses a fake `gh` and a fake server on this machine instead. It prints numbers only: no token, no account
// and no answer text.
import { performance } from 'node:perf_hooks';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import {
  createGithubClient,
  type GithubRepository,
} from '@plumbline/core/tools/github';
import { abortOnSignals } from './abortOnSignals';
import { ownGh } from './ownGh';

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const isReal = process.argv.includes('--real');
if (isReal === process.argv.includes('--rehearse')) {
  throw new Error('give either --real or --rehearse');
}
const [owner = '', repo = ''] = option('repository', 'cli/cli').split('/');
const rounds = Number(option('rounds', '7'));
const wanted = Number(option('pull', '0'));
if (owner === '' || repo === '' || !(rounds >= 1)) {
  throw new Error('--repository is owner/name, and --rounds is 1 or more');
}
const REPOSITORY: GithubRepository = {
  ...{ host: 'github.com', kind: 'github', owner, repo },
};
const stopped = abortOnSignals();

/** The fakes of a rehearsal, whose answers have the form of GitHub's and no more. */
async function rehearsal() {
  const gh = fakeGh({ tokens: { 'github.com': 'made-up' } });
  gh.onPath();
  const id = 'a'.repeat(40);
  const updatedAt = '2026-01-01T00:00:00Z';
  const page = (nodes: readonly object[]) => ({
    ...{ pageInfo: { hasNextPage: false, endCursor: null }, nodes },
  });
  const node = { number: 1, title: 'One', updatedAt, author: null };
  const list = { totalCount: 1, issueCount: 1, ...page([node]) };
  const pullRequest = {
    ...{ ...node, state: 'OPEN', id: 'x', mergeCommit: null },
    ...{ baseRefName: 'main', baseRefOid: id, headRefOid: id },
    ...{ changedFiles: 1, additions: 1, deletions: 1, bodyHTML: '' },
    ...{ viewerDidAuthor: false, headRefName: 'x', all: { totalCount: 1 } },
    ...{ isCrossRepository: false, headRef: null },
    ...{ files: page([]), reviewThreads: page([]), commits: page([]) },
  };
  const repository = { list, all: list, p0: pullRequest, pullRequest };
  const data = {
    ...{ viewer: { login: 'x' }, requested: list, mine: list, repository },
  };
  const server = await fakeGithub(() => ({ body: { data } }));
  return {
    gh: gh.options(),
    addressesOf: () => server.addresses,
    dispose: () => {
      server.dispose();
      gh.dispose();
    },
  };
}

async function main(): Promise<void> {
  const fakes = isReal ? undefined : await rehearsal();
  let requests = 0;
  const client = createGithubClient({
    gh: fakes?.gh ?? ownGh(),
    ...(fakes && { addressesOf: fakes.addressesOf }),
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
    onRequestEnd: () => (requests += 1),
  });
  try {
    // The first question also reads the token and opens the connection, so it is not counted.
    const kind = { state: 'open', whose: 'all' } as const;
    const listed = await client.pulls(REPOSITORY, kind, undefined, stopped);
    if (!listed.ok) {
      throw new Error(listed.error.kind);
    }
    const numbers = listed.value.pulls.map(({ number }) => number);
    const number = wanted || (numbers[0] ?? 1);
    const { next } = listed.value;
    const questions = {
      listAlone: () => client.pulls(REPOSITORY, kind, next, stopped),
      listWithCounts: () => client.pulls(REPOSITORY, kind, undefined, stopped),
      requested: () =>
        client.pulls(
          ...([REPOSITORY, { ...kind, whose: 'requested' }] as const),
          ...([undefined, stopped] as const),
        ),
      marks: () => client.pullMarks(REPOSITORY, numbers, stopped),
      decision: () =>
        client.pullMarks(REPOSITORY, numbers, stopped, ['decision']),
      checks: () => client.pullMarks(REPOSITORY, numbers, stopped, ['checks']),
      opened: () => client.openedPull(REPOSITORY, number, stopped),
    };
    requests = 0;
    const times: Record<string, number[]> = {};
    const failures: Record<string, number> = {};
    for (let round = 0; round < rounds; round += 1) {
      for (const [name, ask] of Object.entries(questions)) {
        const started = performance.now();
        const answer = await ask();
        stopped.throwIfAborted();
        (times[name] ??= []).push(performance.now() - started);
        if (!answer.ok) {
          const failure = `${name}:${answer.error.kind}`;
          failures[failure] = (failures[failure] ?? 0) + 1;
        }
      }
    }
    const medians = Object.entries(times).map(([name, all]) => {
      const sorted = all.toSorted((a, b) => a - b);
      const at = (part: number) =>
        (sorted[Math.floor((sorted.length - 1) * part)] ?? 0).toFixed(0);
      console.log(`${name}: ${at(0.5)} ms, from ${at(0)} to ${at(1)}`);
      return `${name}=${at(0.5)}`;
    });
    // This line alone tells all that is asked for, and names neither the repository nor anybody.
    console.log(
      `REVIEW_QUESTIONS ${isReal ? 'real' : 'rehearsal'} ${medians.join(' ')} rows=${numbers.length} hasSecondPage=${next !== undefined} rounds=${rounds} requests=${requests} failures=${JSON.stringify(failures)}`,
    );
  } finally {
    client.dispose();
    fakes?.dispose();
  }
}

void main().catch((error: unknown) => {
  if (!stopped.aborted) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
});
