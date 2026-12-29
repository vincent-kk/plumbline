import type { Sha } from '#core/tools/git';
import {
  type GithubClient,
  type GithubFailure,
  type GithubRepository,
  isAnswered,
  type PullsAnswer,
  type RequestStop,
} from '#core/tools/github';
import { createCommitMemory } from '#core/tools/repo';
import { LOOKUP_LIMITS } from '../../constants/lookupLimits';

/** Which repository a commit is in makes no difference to how heavy it is. */
const ANYWHERE = '';

/** The commits for which the picture of the author is wanted too. */
export interface PicturedCommits {
  readonly commits: ReadonlySet<Sha>;
  /** Called when the way of asking that tells a picture was refused, unless the other way needs a sign-in as well. */
  readonly onRefused: () => void;
}

/**
 * Asks GitHub for the pull requests of commits.
 * @param commits - Full commit ids, each once.
 * @param onAnswer - Called with every answer as it comes, also when a later one fails.
 * @param pictured - Those of them whose author's picture is wanted: only GraphQL tells it, so it is
 *   used for them also one by one. Where a server refuses that, the commit is asked about with REST at once.
 * @returns What stopped the lookup, or `undefined` when it went through all commits; a
 *   commit without an answer then failed by itself.
 */
export type PullsLookup = (
  repository: GithubRepository,
  commits: readonly Sha[],
  onAnswer: (answer: PullsAnswer) => void,
  stop?: RequestStop,
  pictured?: PicturedCommits,
) => Promise<GithubFailure | undefined>;

/**
 * Creates the lookup of card `prt-6`: as many commits as the kind of the host allows one by one
 * and at once, more in batches one after another. A batch that fails is halved and sent again.
 * @returns The lookup, which remembers per host the size too heavy batches led to and the
 *   commit that failed alone last, and all commits that did, which go last.
 */
export function createPullsLookup(
  client: Pick<GithubClient, 'pullsOfCommit' | 'pullsOfCommits'>,
): PullsLookup {
  const sizes = new Map<string, number>();
  const suspects = new Map<string, Sha>();
  const failedAlone = createCommitMemory<true>();
  /** Notes a commit that failed alone; tells whether another one did just before. */
  const isSecondFailure = (host: string, commit: Sha) => {
    const suspect = suspects.get(host) ?? commit;
    suspects.set(host, commit);
    failedAlone.set(ANYWHERE, commit, true);
    return suspect !== commit;
  };
  /** The number comes first: a refusal that only the picture led to is not the answer about the commit. */
  const askWithPicture = async (
    repository: GithubRepository,
    commit: Sha,
    stop: RequestStop | undefined,
    onRefused: () => void,
  ) => {
    const answer = await client.pullsOfCommits(repository, [commit], stop);
    if (answer.ok || !isAnswered(answer.error)) {
      return answer;
    }
    const other = await client.pullsOfCommit(repository, commit, stop);
    if (other.ok || other.error.kind !== 'auth-required') {
      onRefused();
    }
    if (!other.ok) {
      return other;
    }
    const commits = other.value.commits.map((one) => ({
      ...{ ...one, isPictureRefused: true as const },
    }));
    return { ok: true, value: { ...other.value, commits } } as const;
  };
  const askSingly: PullsLookup = async (
    repository,
    commits,
    onAnswer,
    stop,
    pictured,
  ) => {
    const failures = new Map<Sha, GithubFailure>();
    await Promise.all(
      commits.map(async (commit) => {
        const answer = pictured?.commits.has(commit)
          ? await askWithPicture(repository, commit, stop, pictured.onRefused)
          : await client.pullsOfCommit(repository, commit, stop);
        if (answer.ok) {
          onAnswer(answer.value);
        } else {
          failures.set(commit, answer.error);
        }
      }),
    );
    const { host } = repository;
    const isAnyAnswered = failures.size < commits.length;
    if (isAnyAnswered) {
      suspects.delete(host);
    }
    const refusals = [...failures.values()].filter(
      ({ kind }) => kind !== 'failed' && kind !== 'cancelled',
    );
    if (refusals[0] !== undefined) {
      // One that was ended before it left must not hide what holds for the others.
      return refusals[0];
    }
    for (const [commit, failure] of failures) {
      const isRefusal = failure.kind !== 'failed';
      if (isRefusal || (!isAnyAnswered && isSecondFailure(host, commit))) {
        return failure;
      }
    }
    return undefined;
  };
  const askInBatches: PullsLookup = async (
    repository,
    commits,
    onAnswer,
    stop,
  ) => {
    const { host, kind } = repository;
    let size = sizes.get(host) ?? LOOKUP_LIMITS.firstBatch[kind];
    /** The size that failed, and how many commits come after the batch that did. */
    let halved: { size: number; after: number } | undefined;
    let left: readonly Sha[] = [
      ...commits.filter((commit) => !failedAlone.has(ANYWHERE, commit)),
      ...commits.filter((commit) => failedAlone.has(ANYWHERE, commit)),
    ];
    while (left.length > 0) {
      const batch = left.slice(0, size);
      const [first = ''] = batch;
      const answer = await client.pullsOfCommits(repository, batch, stop);
      if (answer.ok) {
        onAnswer(answer.value);
        left = left.slice(batch.length);
        if (suspects.delete(host) && halved !== undefined) {
          size = halved.size;
          halved = undefined;
        } else if (halved !== undefined && left.length <= halved.after) {
          const least = LOOKUP_LIMITS.smallestKept[kind];
          const kept = Math.min(size, sizes.get(host) ?? size);
          sizes.set(host, Math.max(least, kept));
          halved = undefined;
        }
      } else if (answer.error.kind !== 'failed') {
        return answer.error;
      } else if (batch.length > 1) {
        halved ??= { size, after: left.length - batch.length };
        size = Math.floor(batch.length / 2);
      } else if (isSecondFailure(host, first)) {
        return answer.error;
      } else {
        left = left.slice(1);
      }
    }
    return undefined;
  };
  return (repository, commits, onAnswer, stop, pictured) =>
    commits.length > LOOKUP_LIMITS.singles[repository.kind]
      ? askInBatches(repository, commits, onAnswer, stop)
      : askSingly(repository, commits, onAnswer, stop, pictured);
}
