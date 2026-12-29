import type { GraphChanges } from './graphChanges';

/** What one `status` tells. */
export interface WorktreeStatus extends Omit<
  GraphChanges,
  'operation' | 'isSeveral'
> {
  /** The branch `HEAD` is on, also one without a commit; git's own words for none. */
  readonly branch: string;
}
