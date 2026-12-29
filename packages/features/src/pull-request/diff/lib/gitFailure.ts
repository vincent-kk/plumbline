import { GIT_ERROR, type GitError } from '@plumbline/tools/git';
import type { PullDiffFailure } from '../types/pullDiff';

/** Makes the failure of a local git call, without git's text. */
export function gitFailure({ kind }: GitError): PullDiffFailure {
  return kind === GIT_ERROR.cancelled
    ? { kind: 'cancelled' }
    : { kind: 'git', reason: kind };
}
