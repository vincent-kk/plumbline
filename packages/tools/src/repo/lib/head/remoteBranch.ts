/**
 * Gives the whole name of a remote-tracking branch, as a local one that follows it is told to do.
 * @param branch - Its short name on the remote; empty for what all branches of the remote begin with.
 */
export const remoteBranch = (remote: string, branch: string): string =>
  `refs/remotes/${remote}/${branch}`;
