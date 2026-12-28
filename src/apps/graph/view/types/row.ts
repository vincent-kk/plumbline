import type { PullTrace } from '@tools/pr-trace';
import type { RefLabel } from './refLabel';

/** The pull request of a commit, as far as a row tells of it. */
export interface RowPull {
  readonly number: number;
  /** Missing while only its number is known. */
  readonly state?: 'open' | 'merged' | 'closed';
  /** Its title; missing until GitHub was asked. */
  readonly title?: string;
  /** How sure its number is, while its state is not known. */
  readonly grade?: NonNullable<PullTrace['grade']>;
}

/** The texts of a commit, which are read for the rows on the screen only. */
export interface RowWords {
  readonly subject: string;
  readonly author: string;
  /** In Unix seconds. */
  readonly authoredAt: number;
  readonly pull?: RowPull;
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
