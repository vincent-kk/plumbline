import type { AskedOperation } from '../../types/asked';
import type { BranchesTold } from '../../types/branchRow';
import type { Target } from '../../types/menuNeeds';
import { INPUTS } from './inputs';

/**
 * Finds what brings the user to a branch of a remote: a new branch that follows it, the local one of its name, or a pull when that
 * is checked out. One that follows it by another name does not count: a branch follows the one it was made from.
 * @param told - All branches, since the filters can hide the one of that name; missing until they were told.
 */
export function goToRemote(
  target: Target,
  told: Pick<BranchesTold, 'branches' | 'current'> | undefined,
): AskedOperation {
  const asked = INPUTS['track-branch'](target);
  const local = told?.branches.find(
    ({ ref }) => ref === `refs/heads/${asked.name}`,
  );
  if (local === undefined) {
    return { operation: 'track-branch', input: asked };
  }
  const { otherWorktree, ref, upstream: follows } = local;
  const isCurrent = told?.current === ref;
  const isFollowed = follows === target.ref;
  if (isCurrent && isFollowed) {
    return { operation: 'pull', input: {} };
  }
  const namesake = {
    ...{ of: target.ref, ref },
    ...(follows !== undefined && { follows }),
    ...(isCurrent && { isCurrent }),
    ...(otherWorktree !== undefined && { otherWorktree }),
  };
  return isCurrent || otherWorktree !== undefined
    ? { operation: 'track-branch', input: { ...asked, name: '', namesake } }
    : {
        ...{ operation: 'switch-branch', input: { ref, namesake } },
        ...(isFollowed && { choice: { pullsAfter: true } }),
      };
}
