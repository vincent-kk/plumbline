import type { Sha } from '#core/tools/git';

/** A commit and the base it is judged against (card `prt-5`). */
export interface CommitInBase {
  readonly commit: Sha;
  readonly base: Sha;
}
