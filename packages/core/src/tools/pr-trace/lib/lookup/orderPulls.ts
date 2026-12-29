import type { PullRequestRef } from '#core/tools/github';

/** How soon a pull request in each state is told of. */
const RANKS = { merged: 0, open: 1, closed: 2 } as const;

/**
 * Orders the pull requests of a commit: the merged ones, the earliest first, then the open and
 * the closed ones by number, each once although two pages of an answer may hold it. The first
 * one that is not closed is the choice of card `prt-13`.
 */
export function orderPulls(
  pulls: readonly PullRequestRef[],
): readonly PullRequestRef[] {
  const nameOf = ({ number, repository: { owner, repo } }: PullRequestRef) =>
    [owner, repo, number].join('/');
  const names = pulls.map(nameOf);
  const once = pulls.filter((pull, at) => names.indexOf(nameOf(pull)) === at);
  return once.sort(
    (a, b) =>
      RANKS[a.state] - RANKS[b.state] ||
      (a.mergedAt ?? 0) - (b.mergedAt ?? 0) ||
      a.number - b.number,
  );
}
