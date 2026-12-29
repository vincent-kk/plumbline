import {
  createSharedRead,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type SharedRead,
} from '#core/tools/git';
import { readFirstParentChain, type RepoWorktree } from '#core/tools/repo';

/** The bases remembered per worktree: pushed and unpushed commits have different ones. */
const BASES_KEPT = 2;

/** One chain listing, for all who wait for it. */
type Chain = SharedRead<ReadonlySet<Sha>>;

/**
 * Creates the memory of first-parent chains: one listing per base, kept for the bases each
 * worktree used last. A listing that failed, or that nobody waits for any more, is not kept.
 * @returns The function that gives the chain of `base`; its `signal` ends one wait, and the
 *   listing with the last.
 */
export function createChainMemory(
  runner: GitRunner,
): (
  wt: RepoWorktree,
  base: Sha,
  signal?: AbortSignal,
) => Promise<Result<ReadonlySet<Sha>, GitError>> {
  const worktrees = new Map<string, Map<Sha, Chain>>();
  return (wt, base, signal) => {
    const chains = worktrees.get(wt.gitDir) ?? new Map<Sha, Chain>();
    worktrees.set(wt.gitDir, chains);
    const forget = () => {
      if (chains.get(base) === reading) {
        chains.delete(base);
      }
    };
    const reading: Chain =
      chains.get(base) ??
      createSharedRead(async (ended) => {
        const chain = await readFirstParentChain(runner, wt, base, ended);
        if (!chain.ok) {
          forget();
        }
        return chain;
      }, forget);
    chains.delete(base);
    chains.set(base, reading);
    for (const oldest of [...chains.keys()].slice(0, -BASES_KEPT)) {
      chains.delete(oldest);
    }
    return reading.wait(signal);
  };
}
