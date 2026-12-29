import type { Sha } from '#core/tools/git';

/** A move of `HEAD` from one commit to another. */
export interface HeadMove {
  readonly from: Sha;
  readonly to: Sha;
}
