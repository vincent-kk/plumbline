import type { LOCAL_NOTE } from '../constants/localNotes';
import type { CIRCUMSTANCE, PULL_GRADE } from '../constants/traces';

/** How much a shown answer is worth. */
export type PullGrade = (typeof PULL_GRADE)[keyof typeof PULL_GRADE];

/** Why there is no answer, or no better one. */
export type Circumstance = (typeof CIRCUMSTANCE)[keyof typeof CIRCUMSTANCE];

/** One pull request that contains a commit. */
export interface PullDetail {
  readonly number: number;
  /** Its page. */
  readonly url: string;
  /** As its author wrote it when GitHub was asked; missing while it is not known. */
  readonly title?: string;
  readonly state?: 'open' | 'closed' | 'merged';
  /** When an open one was opened, and another one was closed or merged, in Unix seconds. */
  readonly at?: number;
}

/** What is known about the pull request of a commit; the lenses make the texts. */
export interface PullTrace {
  /** Absent while nothing is known. */
  readonly grade?: PullGrade;
  /** Present with every grade but `none`. */
  readonly number?: number;
  /** The page of the pull request; absent while its repository is not known. */
  readonly url?: string;
  /**
   * Set when GitHub does not know the commit's pull request because the commit was rewritten after
   * the merge: its title names one that was merged at the moment the commit was written.
   */
  readonly isRewritten?: true;
  /** What is doubtful about a number that comes from a merge. */
  readonly note?: (typeof LOCAL_NOTE)[keyof typeof LOCAL_NOTE];
  /** The number the local rules gave, when GitHub's answer differs (card `prt-4`). */
  readonly localNumber?: number;
  /** The pull requests to tell of, the one of `number` first; missing when there is none. */
  readonly pulls?: readonly PullDetail[];
  /** Whether the answer was read from the shared cache. */
  readonly isStored: boolean;
  readonly circumstance?: Circumstance;
  /** When GitHub's limit ends, in Unix seconds, while it makes GitHub unreachable. */
  readonly limitedUntil?: number;
  /** The page of the repository that is asked; absent while it is not known. */
  readonly repositoryUrl?: string;
  /** The GitHub host that is asked, or the one in question when none can be. */
  readonly host?: string;
}
