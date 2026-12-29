import {
  followsOtherRemote,
  remoteBranch,
  type CheckedOut,
} from '@plumbline/core/tools/repo';
import type { OpenState } from '../../types/review';
import { targetOf } from './targetOf';

/**
 * Tells whether the branch of a pull request is checked out: by its name, or by that of the remote one which a branch of
 * another name follows. A branch of a fork has nothing to do with one of its name here, and neither has one that follows
 * another remote.
 */
export function isCheckedOut(
  here: CheckedOut,
  open: Pick<OpenState, 'number' | 'opened' | 'place'>,
): boolean {
  const { opened, place } = open;
  const target = targetOf(open);
  if (here.kind !== 'branch' || !opened || !target) {
    return false;
  }
  if (target.kind === 'pull' && here.name === target.name) {
    return true;
  }
  const { branch, isFromFork } = opened;
  const { follows = '', name } = here;
  const { remote } = place;
  return (
    !isFromFork &&
    !followsOtherRemote(follows, remote) &&
    (name === branch || follows === remoteBranch(remote, branch))
  );
}
