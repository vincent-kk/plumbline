import type { GitError, GitRunner, Result } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { LANDING } from '../../constants/landings';
import type { CommitInBase } from '../../types/commitInBase';
import type { Landing } from '../../types/landing';
import { createChainMemory } from '../commits/createChainMemory';
import { createMergeSearch } from './createMergeSearch';

/** Tells how a commit came into the branch that ends at `base`. */
export type LandingSearch = (
  wt: RepoWorktree,
  pair: CommitInBase,
  signal?: AbortSignal,
) => Promise<Result<Landing, GitError>>;

/**
 * Creates the walk from a commit to a branch, from the repository alone. The line of the branch is read once for all commits;
 * each commit that is not on it costs a walk over the history between both.
 * @param runner - Starts every git call, as background calls.
 */
export function createLandingSearch(runner: GitRunner): LandingSearch {
  const chainOf = createChainMemory(runner);
  const searchMerges = createMergeSearch(runner);
  return async (wt, pair, signal) => {
    const chain = await chainOf(wt, pair.base, signal);
    if (!chain.ok) {
      return chain;
    }
    if (chain.value.has(pair.commit)) {
      return { ok: true, value: { way: LANDING.direct, merges: [] } };
    }
    const found = await searchMerges(wt, pair, signal);
    if (!found.ok) {
      return found;
    }
    const merges = found.value;
    const way = merges.length > 0 ? LANDING.merged : LANDING.absent;
    return { ok: true, value: { way, merges } };
  };
}
