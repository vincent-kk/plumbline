import { limitSeconds, type GithubFailure } from '@plumbline/core/tools/github';
import type { Problem, Unexpected } from '../../types/review';

/**
 * Makes the problem of a request that failed.
 * @param now - The present in Unix seconds, from which a wait is counted.
 */
export function githubProblem(
  failure: GithubFailure | Unexpected,
  host: string,
  now: number,
): Problem {
  if (failure.kind === 'unexpected') {
    return { kind: 'unexpected' };
  }
  if (failure.kind !== 'rate-limited') {
    const circumstance =
      failure.kind === 'auth-required' ? 'auth-required' : 'unreachable';
    return { kind: 'github', circumstance, host };
  }
  const seconds = limitSeconds(failure, now);
  return {
    kind: 'github',
    circumstance: 'unreachable',
    host,
    ...(seconds !== undefined && { limitedUntil: now + seconds }),
  };
}
