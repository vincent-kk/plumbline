import { PULL_BRANCH_PREFIX } from '../../constants/pullBranch';
import type { CheckoutTarget } from '../../types/checkout';
import type { OpenState } from '../../types/review';

/**
 * Tells what has to be checked out for a pull request: its own branch, or one that is made here when that is in a fork or
 * was deleted. GitHub keeps the commits of those by the number.
 * @returns Nothing before GitHub has told of it.
 */
export function targetOf({
  number,
  opened,
  place,
}: Pick<OpenState, 'number' | 'opened' | 'place'>):
  Exclude<CheckoutTarget, { kind: 'back' }> | undefined {
  if (opened === undefined) {
    return undefined;
  }
  const { branch, facts, isBranchGone, isFromFork } = opened;
  const { remote, repository, worktree: wt } = place;
  const pull = { wt, remote, repository, number };
  return isFromFork || isBranchGone
    ? { kind: 'pull', name: `${PULL_BRANCH_PREFIX}${number}`, pull, facts }
    : { kind: 'branch', name: branch, pull, facts };
}
