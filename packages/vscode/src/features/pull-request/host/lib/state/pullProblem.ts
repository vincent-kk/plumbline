import type { PullDiffFailure } from '@plumbline/core/features/pull-request/diff';
import type { Problem, Unexpected } from '../../types/review';
import { githubProblem } from './githubProblem';

/**
 * Turns a failure of a diff or of a filter into what the view tells of it.
 * @param host - The host of the pull request's repository.
 */
export function pullProblem(
  failure: Exclude<PullDiffFailure, { kind: 'cancelled' }> | Unexpected,
  host: string,
  nowSeconds: number,
): Problem {
  if (failure.kind === 'github') {
    return githubProblem(failure.failure, host, nowSeconds);
  }
  return failure.kind === 'git-sign-in' || failure.kind === 'git-host-key'
    ? { ...failure, host }
    : failure;
}
