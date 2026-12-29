import type { Sha } from '@plumbline/tools/git';

/** The commit a head is compared with. */
export interface PullBase {
  readonly commit: Sha;
  /** Whether git had others to choose from, because the branches had merged each other. */
  readonly isOneOfSeveral: boolean;
}
