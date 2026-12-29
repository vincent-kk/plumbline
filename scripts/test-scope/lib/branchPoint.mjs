import { askGit } from './askGit.mjs';

/**
 * Tells where the branch left `master` of GitHub, as it was fetched last.
 * @returns Its commit, and nothing when the two have none in common or `origin/master` is not there.
 */
export const branchPoint = () =>
  askGit('merge-base', 'origin/master', 'HEAD')?.trim();
