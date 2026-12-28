import type { StateBefore } from '../../types/stateBefore';

/**
 * Tells whether a run left files in conflict that were in none before it.
 * @param now - How many files are in conflict after it.
 */
export const hasNewConflicts = (
  now: number,
  { conflicted }: StateBefore,
): boolean => conflicted !== undefined && now > conflicted;
