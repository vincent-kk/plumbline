import type { Sha } from '@plumbline/tools/git';

/**
 * What `HEAD` is: on a branch, on a commit alone, or on a branch that has no commit yet or, when
 * `unreadable` names it, none that can be read. When `unreadable` holds `HEAD`, the commit alone is
 * missing.
 */
export type GraphHead =
  | { readonly kind: 'branch'; readonly name: string; readonly commit: Sha }
  | { readonly kind: 'detached'; readonly commit: Sha }
  | { readonly kind: 'unborn'; readonly name: string };

/** A branch, local or remote. */
export interface GraphBranch {
  /** The whole name, such as `refs/heads/main`; it tells a local branch from a remote one. */
  readonly ref: string;
  /** Without `refs/heads/`, or without `refs/remotes/` and the remote. */
  readonly name: string;
  readonly commit: Sha;
  /** The commit time of `commit`, in Unix seconds; the age of a branch is counted from it. */
  readonly committedAt: number;
}

/** A local branch. */
export interface GraphLocalBranch extends GraphBranch {
  /** What it follows. */
  readonly upstream?: {
    /** The whole name, that of a `GraphRemoteBranch` unless it follows a local one. */
    readonly ref: string;
    /**
     * What a remote has under it, as git finds it by the settings; missing when it is of no remote. The two names can have
     * nothing in common, so neither may be cut out of the other.
     */
    readonly there?: { readonly remote: string; readonly ref: string };
    /** Set when git says that a push without any words goes there too, by whatever settings. */
    readonly isPushPlace?: true;
  };
  /**
   * The top level of another worktree that has it checked out: it can then be neither checked
   * out nor deleted here.
   */
  readonly otherWorktree?: string;
}

/** A remote-tracking branch. */
export interface GraphRemoteBranch extends GraphBranch {
  /** The name of the remote, which may hold a slash; empty when the branch is in no folder. */
  readonly remote: string;
}

/** A tag that leads to a commit. */
export interface GraphTag {
  readonly name: string;
  /** The commit, also for an annotated tag. */
  readonly commit: Sha;
}

/** One entry of the stash. */
export interface GraphStash {
  /** git's name for it now, such as `stash@{0}`; it changes when a newer one comes or goes. */
  readonly name: string;
  /** The message, such as `WIP on main: 1a2b3c4 Subject`. */
  readonly message: string;
  /** Its own commit, which is a row of the graph. */
  readonly commit: Sha;
  /** The commit it was made on: the only parent its row has. */
  readonly parent: Sha;
}

/** The references the graph draws; those of tools, such as `refs/notes`, are not among them. */
export interface GraphRefs {
  readonly head: GraphHead;
  readonly branches: readonly GraphLocalBranch[];
  readonly remoteBranches: readonly GraphRemoteBranch[];
  readonly tags: readonly GraphTag[];
  /** The newest first. */
  readonly stashes: readonly GraphStash[];
  /**
   * Whole names of references that are there and could not be read, because their commit is missing
   * or their file holds none; `HEAD` and entries such as `stash@{1}` can be among them. The graph is whole but for what only they lead to.
   */
  readonly unreadable: readonly string[];
}

/** Which references the user wants to see; all of them when every field is missing. */
export interface RefChoice {
  /**
   * Whole names of the branches to see and no other. The fields below then hide none of them.
   */
  readonly onlyBranches?: readonly string[];
  readonly hidesLocalBranches?: boolean;
  readonly hidesRemoteBranches?: boolean;
  /** The names of remotes whose branches are hidden. */
  readonly hiddenRemotes?: readonly string[];
  readonly hidesTags?: boolean;
  readonly hidesStashes?: boolean;
  /** Hides branches whose last commit is older than so many days. */
  readonly inactiveDays?: number;
}

/** What a choice leaves. */
export interface ChosenRefs {
  /** The references to name in the graph. */
  readonly refs: GraphRefs;
  /** The commits to begin with, each once. */
  readonly starts: readonly Sha[];
  /** The names of `onlyBranches` that no longer exist. */
  readonly missing: readonly string[];
}
