import {
  createSharedRead,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type SharedRead,
} from '#tools/git';
import { readFirstParentChain, type RepoWorktree } from '#tools/repo';

/** The bases remembered per worktree: pushed and unpushed commits have different ones. */
const BASES_KEPT = 2;

/** One chain listing, for all who wait for it. */
type Chain = SharedRead<ReadonlySet<Sha>>;

/** Gives first-parent chains. */
export interface ChainMemory {
  /** Gives the chain of `base`. `signal` ends one wait, and the listing with the last. */
  chainOf(
    wt: RepoWorktree,
    base: Sha,
    signal?: AbortSignal,
  ): Promise<Result<ReadonlySet<Sha>, GitError>>;
  /** Forgets those of a worktree, whose commits have another history now. */
  forget(wt: RepoWorktree): void;
}

/**
 * Creates the memory of first-parent chains: one listing per base, kept for the bases each
 * worktree used last. A listing that failed, or that nobody waits for any more, is not kept.
 */
export function createChainMemory(runner: GitRunner): ChainMemory {
  const worktrees = new Map<string, Map<Sha, Chain>>();
  const chainOf: ChainMemory['chainOf'] = (wt, base, signal) => {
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
  return { chainOf, forget: (wt) => void worktrees.delete(wt.gitDir) };
}
