import type { CommitPulls } from '#core/tools/github';
import type { PullChoice } from '../../types/pullChoice';
import { orderPulls } from './orderPulls';

/**
 * Chooses the pull request of a commit (card `prt-13`): the earliest merged one, else the
 * open one with the lowest number. The checked-out branch plays no part.
 * @param isContained - Whether the asked remote is known to contain the commit.
 */
export function choosePull(
  { known, complete, pulls }: CommitPulls,
  isContained: boolean,
): PullChoice {
  if (!known) {
    return { kind: 'unknown-commit' };
  }
  const [first] = orderPulls(pulls);
  if (first?.mergedAt !== undefined) {
    const { number, mergedAt, repository } = first;
    return { kind: 'merged', number, mergedAt, repository, certain: complete };
  }
  if (!complete) {
    return { kind: 'incomplete' };
  }
  return first?.state === 'open'
    ? { kind: 'open', number: first.number, repository: first.repository }
    : { kind: 'none', certain: isContained && first === undefined };
}
