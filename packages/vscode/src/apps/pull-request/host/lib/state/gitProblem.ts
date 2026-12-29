import type { GitError } from '@plumbline/core/tools/git';
import type { Problem, Unexpected } from '../../types/review';

/** Makes the problem of a git call that failed. */
export function gitProblem(error: GitError | Unexpected): Problem {
  return error.kind === 'unexpected'
    ? { kind: 'unexpected' }
    : { kind: 'git', reason: error.kind };
}
