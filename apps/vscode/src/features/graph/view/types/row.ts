import type { RefLabel } from './refLabel';

/** The texts of a commit, which are read for the rows on the screen only. */
export interface RowWords {
  readonly subject: string;
  readonly author: string;
  /** In Unix seconds. */
  readonly authoredAt: number;
}

/** All that the row of a commit is drawn from. */
export interface RowFacts {
  readonly id: string;
  /** Missing until they were read. */
  readonly words: RowWords | undefined;
  readonly labels: readonly RefLabel[];
  readonly isMerge: boolean;
  /** `HEAD` is here. */
  readonly isCurrent: boolean;
}
