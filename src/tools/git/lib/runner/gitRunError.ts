import type { GitError } from '../../types/gitError';

/**
 * Thrown at the end of a `GitRunner.stream` iteration when the call failed; `run`
 * returns the same `GitError` in its `Result` instead.
 */
export class GitRunError extends Error {
  /**
   * @param error - Why the call failed.
   */
  constructor(readonly error: GitError) {
    super(`git call failed: ${error.kind}`);
    this.name = 'GitRunError';
  }
}
