import { remoteBranch } from './remoteBranch';

/** Where every remote-tracking branch is; a branch can also follow a local one. */
const REMOTES = 'refs/remotes/';

/**
 * Tells whether a local branch follows one of another remote, so that it is not the branch of that name on this one.
 * @param follows - The whole name of what it follows, as in `CheckedOut`; empty when it follows none.
 */
export const followsOtherRemote = (follows: string, remote: string): boolean =>
  follows.startsWith(REMOTES) && !follows.startsWith(remoteBranch(remote, ''));
