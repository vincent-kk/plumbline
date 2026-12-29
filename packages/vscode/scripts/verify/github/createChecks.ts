import type { Result, Sha } from '@plumbline/core/tools/git';
import type {
  GithubClient,
  GithubFailure,
  GithubRepository,
  PullRequestRef,
  PullsAnswer,
} from '@plumbline/core/tools/github';
import {
  askSquashedHeads,
  SQUASHED,
} from '../../measure/github/askSquashedHeads';

/** A commit with the merged pull requests GitHub named for it when the sample was made. */
export interface StoredCommit {
  readonly commit: Sha;
  readonly merged: readonly number[];
}

/** What an answer held: counts only, and what was not as expected in plain words. */
export interface Outcome {
  readonly seen?: Readonly<Record<string, number>>;
  readonly wrong?: readonly string[];
  readonly failure?: GithubFailure;
}

/** One question of the extension, asked of the real GitHub. */
export interface Check {
  readonly name: string;
  readonly ask: () => Promise<Outcome>;
}

/** The sizes of the batches; the last one is the extension's first batch for github.com. */
const BATCHES = [1, 10, 25] as const;
const NUMBERS = 10;
/** No repository has them. */
const NO_COMMIT = '1'.repeat(40);
const NO_PULL = 999_999_999;

/** Gives the words of the claims that do not hold. */
const claims = (held: Readonly<Record<string, boolean>>) =>
  Object.keys(held).filter((words) => !held[words]);

const withTitle = (pulls: readonly PullRequestRef[]) =>
  pulls.filter(({ title }) => title !== undefined).length;

/** Judges the answer about some commits against the stored numbers. */
function judgeCommits(
  answer: Result<PullsAnswer, GithubFailure>,
  asked: readonly StoredCommit[],
  hasPictures: boolean,
): Outcome {
  if (!answer.ok) {
    return { failure: answer.error };
  }
  const { commits, defaultBranch } = answer.value;
  const byCommit = new Map(commits.map((one) => [one.commit, one]));
  const pulls = commits.flatMap((one) => one.pulls);
  const seen = {
    commits: commits.length,
    known: commits.filter(({ known, complete }) => known && complete).length,
    withStoredPulls: asked.filter(({ commit, merged }) =>
      merged.every((number) =>
        byCommit
          .get(commit)
          ?.pulls.some(
            (pull) => pull.number === number && pull.state === 'merged',
          ),
      ),
    ).length,
    titles: withTitle(pulls),
    pictures: commits.filter((one) => one.authorPicture !== undefined).length,
  };
  return {
    seen,
    wrong: claims({
      'not every commit is known': seen.known === asked.length,
      'a stored pull request is missing': seen.withStoredPulls === asked.length,
      'a title is missing': seen.titles === pulls.length,
      'no default branch': defaultBranch !== undefined || pulls.length === 0,
      'no picture': !hasPictures || seen.pictures > 0,
    }),
  };
}

const ALL = { whose: 'all', state: 'open' } as const;

/**
 * Creates the checks in the order they run: each question the extension asks, about commits and
 * pull requests of a public repository whose answers are known.
 * @param sample - Enough stored commits for every batch, each once.
 */
export function createChecks(
  client: GithubClient,
  repository: GithubRepository,
  sample: readonly StoredCommit[],
  signal: AbortSignal,
): readonly Check[] {
  const left = [...sample];
  const single = left.splice(0, 1);
  const ids = (asked: readonly StoredCommit[]) =>
    asked.map(({ commit }) => commit);
  const [[mergedNumber, landed] = [0, '']] = SQUASHED;
  let openNumber: number | undefined;
  const askFacts = async (
    number: number,
    judge: (facts: { state: string; merge?: Sha }) => readonly string[],
  ): Promise<Outcome> => {
    const opened = await client.openedPull(repository, number, signal);
    if (!opened.ok) {
      return { failure: opened.error };
    }
    if (opened.value === undefined) {
      return { wrong: ['there is no such pull request'] };
    }
    const { checks, decision, facts } = opened.value;
    const seen = {
      decisions: decision === undefined ? 0 : 1,
      checks: checks === undefined || checks === 'unknown' ? 0 : 1,
    };
    return { seen, wrong: judge(facts) };
  };
  return [
    {
      name: 'one-commit',
      ask: async () => {
        const [{ commit } = { commit: '' }] = single;
        const answer = await client.pullsOfCommit(repository, commit, signal);
        return judgeCommits(answer, single, false);
      },
    },
    ...BATCHES.map((size) => {
      const asked = left.splice(0, size);
      return {
        name: `commits-${size}`,
        ask: async () =>
          judgeCommits(
            await client.pullsOfCommits(repository, ids(asked), signal),
            asked,
            // An author without an account has none, so a small batch may hold no picture.
            size > 1,
          ),
      };
    }),
    {
      name: 'unknown-commit',
      ask: async () => {
        const asked = [NO_COMMIT];
        const answer = await client.pullsOfCommits(repository, asked, signal);
        return answer.ok
          ? {
              wrong: claims({
                'a commit that does not exist is known':
                  answer.value.commits[0]?.known === false,
              }),
            }
          : { failure: answer.error };
      },
    },
    {
      name: 'numbers',
      ask: async () => {
        const numbers = [
          ...new Set(sample.flatMap(({ merged }) => merged)),
        ].slice(0, NUMBERS);
        const answer = await client.pullsByNumber(repository, numbers, signal);
        if (!answer.ok) {
          return { failure: answer.error };
        }
        const { pulls } = answer.value;
        const seen = { pulls: pulls.length, titles: withTitle(pulls) };
        return {
          seen,
          wrong: claims({
            'a pull request is missing': seen.pulls === numbers.length,
            'a title is missing': seen.titles === seen.pulls,
          }),
        };
      },
    },
    {
      name: 'open-list',
      ask: async () => {
        const first = await client.pulls(
          ...([repository, ALL, undefined, signal] as const),
        );
        if (!first.ok) {
          return { failure: first.error };
        }
        const { pulls, next } = first.value;
        openNumber = pulls[0]?.number;
        if (next === undefined) {
          return { seen: { first: pulls.length }, wrong: ['no second page'] };
        }
        const second = await client.pulls(repository, ALL, next, signal);
        if (!second.ok) {
          return { failure: second.error };
        }
        const seen = {
          first: pulls.length,
          second: second.value.pulls.length,
        };
        return {
          seen,
          wrong: claims({
            'an empty page': seen.first > 0 && seen.second > 0,
          }),
        };
      },
    },
    {
      name: 'requested-list',
      ask: async () => {
        // How many there are is the user's own matter, so only the answer counts.
        const answer = await client.pulls(
          repository,
          { ...ALL, whose: 'requested' },
          undefined,
          signal,
        );
        return answer.ok ? {} : { failure: answer.error };
      },
    },
    {
      name: 'merged-pull',
      ask: () =>
        askFacts(mergedNumber, ({ state, merge }) =>
          claims({
            'it is not merged': state === 'merged',
            'its commit is another one': merge === landed,
          }),
        ),
    },
    {
      name: 'open-pull',
      ask: async () =>
        openNumber === undefined
          ? { wrong: ['the list named none'] }
          : askFacts(openNumber, () => []),
    },
    {
      name: 'missing-pull',
      ask: async () => {
        const facts = await client.openedPull(repository, NO_PULL, signal);
        return facts.ok
          ? {
              wrong: claims({
                'a number of nothing has facts': facts.value === undefined,
              }),
            }
          : { failure: facts.error };
      },
    },
    {
      name: 'squashed-heads',
      ask: async () => {
        const failures: GithubFailure[] = [];
        const seen = await askSquashedHeads(
          client,
          repository,
          (failure) => failures.push(failure),
          signal,
        );
        const [failure] = failures;
        return {
          seen,
          ...(failure && { failure }),
          wrong: claims({
            'a merged commit is another one':
              seen.landedAsKnown === SQUASHED.size,
            'REST does not name one': seen.restFound === SQUASHED.size,
            'GraphQL does not name one': seen.graphqlFound === SQUASHED.size,
          }),
        };
      },
    },
  ];
}
