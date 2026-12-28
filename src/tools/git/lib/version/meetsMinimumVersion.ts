import { MINIMUM_GIT_VERSION } from '../../constants/minimumGit';
import { isAtLeast } from './isAtLeast';
import type { GitVersion } from './parseGitVersion';

/**
 * @param version - The installed release.
 * @returns Whether it is the minimum release or later.
 */
export function meetsMinimumVersion(version: GitVersion): boolean {
  return isAtLeast(version, MINIMUM_GIT_VERSION);
}
