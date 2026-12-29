import type { Sha } from '#core/tools/git';
import type { LOCAL_NOTE } from '../constants/localNotes';

/**
 * A pull request number found without asking GitHub. It is never confirmed (card `prt-3`),
 * so it holds no grade.
 */
export interface LocalAnswer {
  readonly number: number;
  readonly note?: (typeof LOCAL_NOTE)[keyof typeof LOCAL_NOTE];
}

/** The commits between a commit and the base that descend from it, by id. */
export type DescendantGraph = ReadonlyMap<
  Sha,
  { readonly parents: readonly Sha[]; readonly title: string }
>;
