import type { PullRequestRef } from '../../types/pulls';
import { isRepositoryName } from '../remote/isRepositoryName';

/**
 * Reads `<owner>/<repo>` from a field of an answer.
 * @returns Both names, or `undefined` for anything GitHub does not allow as such.
 */
export function readFullName(
  value: unknown,
): PullRequestRef['repository'] | undefined {
  const [owner = '', repo = '', ...others] = String(value).split('/');
  return isRepositoryName(owner) &&
    isRepositoryName(repo) &&
    others.length === 0
    ? { owner, repo }
    : undefined;
}
