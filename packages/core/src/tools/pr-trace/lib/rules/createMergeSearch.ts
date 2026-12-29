import {
  createSemaphore,
  GIT_ERROR,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { CommitInBase } from '../../types/commitInBase';
import type { MergeCommit } from '../../types/mergeCommit';
import { readDescendants } from '../commits/readDescendants';
import { findMerges } from './findMerges';

/** Searches for merges at once (card `prt-2`); a policy value without a measurement. */
const SEARCHES_AT_ONCE = 2;

/** Finds the merges that brought a commit into a base, as `findMerges` orders them. */
export type MergeSearch = (
  wt: Worktree,
  pair: CommitInBase,
  signal: AbortSignal | undefined,
) => Promise<Result<readonly MergeCommit[], GitError>>;

/**
 * Creates the search for merges. All its calls together run at most `SEARCHES_AT_ONCE`
 * git processes; a cancelled call gives up its place in the queue.
 */
export function createMergeSearch(runner: GitRunner): MergeSearch {
  const searches = createSemaphore(SEARCHES_AT_ONCE);
  return async (wt, pair, signal) => {
    const release = await searches.acquire(signal);
    if (release === undefined) {
      return { ok: false, error: { kind: GIT_ERROR.cancelled } };
    }
    try {
      const graph = await readDescendants(runner, wt, pair, signal);
      return graph.ok
        ? { ok: true, value: findMerges(graph.value, pair) }
        : graph;
    } finally {
      release();
    }
  };
}
