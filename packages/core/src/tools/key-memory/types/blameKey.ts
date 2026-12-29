import type { GitError, Result, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { KEY_ERROR } from '../constants/errorKinds';

/**
 * The material of a blame cache key (card `km-1`). Two worktrees, clones included,
 * with equal material share one cache entry; `blame-engine` adds its entry format version.
 */
export interface BlameKey {
  /** The last commit that changed the path at the viewed `HEAD`. */
  readonly commit: Sha;
  /** The path from the worktree top level, as the tree's bytes. */
  readonly path: Uint8Array;
  /** The blame options as the caller gave them, an explicit ignore file's hash included. */
  readonly options: string;
  /** Hexadecimal SHA-256 of the `shallow` file, or empty when there is none. */
  readonly shallowHash: string;
  /** Hexadecimal SHA-256 of the `info/grafts` file, or empty when there is none. */
  readonly graftsHash: string;
  /** The installed git version, such as `2.56.1`. */
  readonly gitVersion: string;
}

/** Why no key was built: `no-key` when git found no changing commit (an untracked path). */
export type KeyError = { kind: typeof KEY_ERROR.noKey } | GitError;

/** Per-worktree memory of last changing commits (cards `km-1` to `km-4`). */
export interface KeyMemory {
  /**
   * Builds the key of `path` at `head`, from memory when it holds the commit. A `head`
   * other than the last one seen forgets first, by card `km-2`: only the paths that changed when the last one is on the
   * first-parent chain of `head`, everything otherwise or when a listing fails. Each move clears the masks.
   * @param options - The blame options, which become part of the key.
   */
  keyFor(
    wt: RepoWorktree,
    path: Uint8Array,
    head: Sha,
    options: string,
    signal?: AbortSignal,
  ): Promise<Result<BlameKey, KeyError>>;
  /**
   * Builds the key that `path` has at a commit which nobody works on, such as one side of a comparison. It is the same key as
   * with that commit as `HEAD`, but what is remembered of `HEAD` stays, and nothing of this commit is remembered.
   */
  keyAt(
    wt: RepoWorktree,
    path: Uint8Array,
    commit: Sha,
    options: string,
    signal?: AbortSignal,
  ): Promise<Result<BlameKey, KeyError>>;
  /** Forgets everything of a worktree, its masks too, for a `shallow`, grafts or git version change. */
  reset(wt: RepoWorktree): void;
  /**
   * Names the span in which the worktree's masks last: a `HEAD` move, a changed
   * `shallow`, grafts or git version, and a `reset` each end the masks and start another.
   * @returns A number no earlier era of this worktree had.
   */
  maskEra(wt: RepoWorktree): number;
  /**
   * Records that a recheck masked `path` at `head` in this worktree (card `km-4`).
   * @param era - {@link KeyMemory.maskEra} when the recheck started.
   * @returns Whether the mask was recorded; `false` when that era is over.
   */
  mask(wt: RepoWorktree, path: Uint8Array, head: Sha, era: number): boolean;
  /** @returns Whether `path` is masked at `head` in the present era. */
  isMasked(wt: RepoWorktree, path: Uint8Array, head: Sha): boolean;
}
