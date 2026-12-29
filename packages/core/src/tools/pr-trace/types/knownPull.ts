import type { PullRequestRef } from '#core/tools/github';

/** What is kept of a pull request to tell of it. */
export type KnownPull = Pick<
  PullRequestRef,
  | 'number'
  | 'state'
  | 'repository'
  | 'title'
  | 'createdAt'
  | 'closedAt'
  | 'mergedAt'
>;

/** One that was merged, which never changes but for its title. */
export type MergedPull = Pick<KnownPull, 'number' | 'repository' | 'title'> & {
  /** In Unix seconds. */
  readonly mergedAt: number;
};
