import type { Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { LOOKUP_DEPTH } from '#core/tools/pr-trace/constants/traces';
import type { LookupDepth } from '#core/tools/pr-trace/types/lookupDepth';

/** What a view shows. */
export interface View {
  readonly wt: RepoWorktree;
  readonly commits: ReadonlySet<Sha>;
  readonly knownOnly: ReadonlySet<Sha>;
  /** Whether it shows who made them. */
  readonly showsAuthors: boolean;
}

/**
 * Tells how deep each commit is looked up that views show: one that is only to be known from what is stored less deep,
 * unless another view shows it whole.
 * @param views - Those of one worktree.
 * @param full - The depth for the commits that a view shows whole.
 */
export function wantedDepths(
  views: readonly Pick<View, 'commits' | 'knownOnly'>[],
  full: LookupDepth,
): ReadonlyMap<Sha, LookupDepth> {
  const { stored } = LOOKUP_DEPTH;
  return new Map<Sha, LookupDepth>([
    ...views.flatMap(({ knownOnly }) =>
      [...knownOnly].map((commit) => [commit, stored] as const),
    ),
    ...views.flatMap(({ commits }) =>
      [...commits].map((commit) => [commit, full] as const),
    ),
  ]);
}
