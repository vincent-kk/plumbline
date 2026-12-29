import { GitRunError, type GitError, type Result } from '@plumbline/tools/git';

/**
 * Gives the value of a read.
 * @throws GitRunError when it failed.
 */
export function valueOf<T>(result: Result<T, GitError>): T {
  if (!result.ok) {
    throw new GitRunError(result.error);
  }
  return result.value;
}
