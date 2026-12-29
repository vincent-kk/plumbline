// Measurement of the pull request lookups against github.com: the same client,
// requests and token as the extension, for the stored sample of cli/cli.
// Usage: pnpm run vscode measure:pulls (--real | --rehearse) --way <way> [--count 40]
//   --way rest-1       one REST request at a time
//   --way rest-8       REST requests, eight at a time
//   --way graphql-<n>  GraphQL requests of n commits each, one at a time
//   --way numbers-<n>  requests for n pull requests by their numbers, one at a time
//   --way unknown      one REST request about a commit that does not exist
//   --way squashed     the heads of a few squash-merged pull requests, each by REST and GraphQL
// `--real` runs `gh auth token` for github.com and asks github.com, so run it only when you mean to.
// `--rehearse` uses a fake `gh` and a fake server on this machine instead. It prints numbers
// only: no token, no account, no header and no answer text. Ctrl-C ends it and removes the files
// of a rehearsal; a real run writes none.
import { performance } from 'node:perf_hooks';
import * as fs from 'node:fs';
import { pullAnswers } from '#vscode/__tests__/extension/pullAnswers';
import {
  reviewAnswers,
  type ReviewedPull,
} from '#vscode/__tests__/extension/reviewAnswers';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import {
  createGithubClient,
  type GithubFailure,
  type GithubRepository,
} from '@plumbline/core/tools/github';
import { abortOnSignals } from './abortOnSignals';
import { askSquashedHeads, SQUASHED } from './askSquashedHeads';
import { ownGh } from './ownGh';

const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'cli',
  repo: 'cli',
};
const SAMPLE = 'scripts/verify/pr-rules/storedSample.json';
/** No repository has it: a full id of one digit. */
const NO_COMMIT = '1'.repeat(40);

const option = (name: string, fallback?: string) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? fallback : process.argv[index + 1];
  if (value === undefined) {
    throw new Error(`--${name} is required`);
  }
  return value;
};
const isReal = process.argv.includes('--real');
if (isReal === process.argv.includes('--rehearse')) {
  throw new Error('give either --real or --rehearse');
}
const way = option('way');
const batch = Number(/^(?:graphql|numbers)-(\d+)$/.exec(way)?.[1] ?? 1);
const atOnce = way === 'rest-8' ? 8 : 1;
if (
  !/^(?:rest-1|rest-8|unknown|squashed|(?:graphql|numbers)-[1-9]\d*)$/.test(way)
) {
  throw new Error(`unknown way ${way}`);
}

/** Aborted when the run is to end early. */
const stopped = abortOnSignals();

const sample = JSON.parse(fs.readFileSync(SAMPLE, 'utf8')) as {
  sha: string;
  T: number[];
}[];
/** GitHub's stored merged pull requests of each commit of the sample. */
const stored = new Map(sample.map(({ sha, T }) => [sha, T]));
const commits =
  way === 'unknown'
    ? [NO_COMMIT]
    : [...stored.keys()].slice(0, Number(option('count', '40')));

/** The fakes of a rehearsal; nothing of them starts for a real run. */
async function rehearsal() {
  const gh = fakeGh({ tokens: { 'github.com': 'made-up' } });
  gh.onPath();
  // The heads of the squashed ones are their numbers; the last one's is not known to have any.
  const squashed = [...SQUASHED].map(([number, merge]): ReviewedPull => ({
    ...{ number, merge, base: merge, head: String(number).padStart(40, '0') },
    ...{ files: 1, additions: 1, deletions: 0 },
  }));
  const squashedOf = (commit: string) =>
    squashed.slice(0, -1).find(({ head }) => head === commit)?.number;
  const server = await fakeGithub((request) =>
    request.path.includes(NO_COMMIT)
      ? {
          status: 422,
          body: { message: `No commit found for SHA: ${NO_COMMIT}` },
        }
      : (reviewAnswers(request, squashed) ??
        pullAnswers(
          request,
          (commit) =>
            (stored.get(commit) ?? [squashedOf(commit) ?? []].flat()).map(
              (number) => ({ number, state: 'MERGED' }),
            ),
          'cli/cli',
        )),
  );
  return {
    gh: gh.options(),
    addressesOf: () => server.addresses,
    dispose: () => {
      server.dispose();
      gh.dispose();
    },
  };
}

/** Asks for every commit in the chosen way and prints one line of numbers. */
async function main(): Promise<void> {
  const fakes = isReal ? undefined : await rehearsal();
  const statuses: Record<string, number> = {};
  let ghStarts = 0;
  const client = createGithubClient({
    gh: {
      ...(fakes?.gh ?? ownGh()),
      onStart: () => (ghStarts += 1),
    },
    ...(fakes && { addressesOf: fakes.addressesOf }),
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
    onRequestEnd: ({ status = 'none' }) =>
      (statuses[status] = (statuses[status] ?? 0) + 1),
  });
  const times: number[] = [];
  const failures: Record<string, number> = {};
  const seen = {
    answered: 0,
    unknown: 0,
    agree: 0,
    branch: 0,
    titles: 0,
    pictures: 0,
  };
  const countFailure = (failure: GithubFailure) => {
    const { kind } = failure;
    const name = 'reason' in failure ? `${kind}:${failure.reason}` : kind;
    failures[name] = (failures[name] ?? 0) + 1;
  };
  const countTitles = (pulls: readonly { title?: string }[]) =>
    pulls.filter(({ title }) => title !== undefined).length;
  const askNumbers = async (asked: string[]) => {
    const numbers = asked.flatMap((commit) => stored.get(commit)?.[0] ?? []);
    const started = performance.now();
    const answer = await client.pullsByNumber(REPOSITORY, numbers, stopped);
    stopped.throwIfAborted();
    times.push(performance.now() - started);
    if (!answer.ok) {
      countFailure(answer.error);
      return;
    }
    seen.answered += answer.value.pulls.length;
    seen.titles += countTitles(answer.value.pulls);
  };
  const ask = async (asked: string[]) => {
    if (way.startsWith('numbers')) {
      return askNumbers(asked);
    }
    const started = performance.now();
    const answer = way.startsWith('graphql')
      ? await client.pullsOfCommits(REPOSITORY, asked, stopped)
      : await client.pullsOfCommit(REPOSITORY, asked[0] ?? NO_COMMIT, stopped);
    stopped.throwIfAborted();
    times.push(performance.now() - started);
    if (!answer.ok) {
      countFailure(answer.error);
      return;
    }
    seen.branch += answer.value.defaultBranch === undefined ? 0 : 1;
    for (const { commit, known, pulls, authorPicture } of answer.value
      .commits) {
      seen.pictures += authorPicture === undefined ? 0 : 1;
      seen.answered += 1;
      seen.unknown += known ? 0 : 1;
      seen.titles += countTitles(pulls);
      const merged = pulls
        .filter(({ state }) => state === 'merged')
        .map(({ number }) => number);
      const before = stored.get(commit) ?? [];
      seen.agree +=
        merged.length === before.length &&
        merged.every((number) => before.includes(number))
          ? 1
          : 0;
    }
  };
  try {
    if (way === 'squashed') {
      const found = await askSquashedHeads(
        client,
        REPOSITORY,
        countFailure,
        stopped,
      );
      console.log(
        `SQUASHED ${isReal ? 'real' : 'rehearsal'} pulls=${SQUASHED.size} landedAsKnown=${found.landedAsKnown} restFound=${found.restFound} graphqlFound=${found.graphqlFound} statuses=${JSON.stringify(statuses)} failures=${JSON.stringify(failures)} ghStarts=${ghStarts}`,
      );
      return;
    }
    // The first request also reads the token and opens the connection.
    const first = performance.now();
    await ask(commits.slice(0, 1));
    const firstMs = performance.now() - first;
    times.length = 0;
    const rest = commits.slice(way === 'unknown' ? 1 : 0);
    const groups = Array.from(
      { length: Math.ceil(rest.length / batch) },
      (_, i) => rest.slice(i * batch, (i + 1) * batch),
    );
    const started = performance.now();
    await Promise.all(
      Array.from({ length: atOnce }, async () => {
        for (
          let next = groups.shift();
          next !== undefined;
          next = groups.shift()
        ) {
          await ask(next);
        }
      }),
    );
    const totalMs = performance.now() - started;
    const sorted = times.slice().sort((a, b) => a - b);
    const at = (part: number) =>
      (sorted[Math.floor((sorted.length - 1) * part)] ?? 0).toFixed(0);
    console.log(
      `PULLS ${isReal ? 'real' : 'rehearsal'} way=${way} commits=${rest.length} firstMs=${firstMs.toFixed(0)} medianMs=${at(0.5)} p90Ms=${at(0.9)} maxMs=${at(1)} totalMs=${totalMs.toFixed(0)} statuses=${JSON.stringify(statuses)} failures=${JSON.stringify(failures)} answered=${seen.answered} unknownCommits=${seen.unknown} sameMergedAsStored=${seen.agree} titles=${seen.titles} pictures=${seen.pictures} answersWithDefaultBranch=${seen.branch} ghStarts=${ghStarts}`,
    );
  } finally {
    client.dispose();
    fakes?.dispose();
  }
}

void main().catch((error: unknown) => {
  if (stopped.aborted) {
    return;
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
