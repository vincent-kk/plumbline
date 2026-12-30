import type { Distance, GraphHead, GraphOperation } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';

/** What every preview knows of the worktree. */
export interface CommonFacts {
  readonly head: GraphHead;
  /** What git is in the middle of. */
  readonly operation?: GraphOperation;
}

/** How far two histories are from each other. */
export interface CountedFacts extends Distance {
  /** Set when the end of a shallow clone can make a count wrong. */
  readonly isInDoubt?: true;
}

/** A reference of a remote that is kept here: the names here and there can have nothing in common. */
export interface Followed {
  /** Its whole name here. */
  readonly ref: string;
  readonly remote: string;
  /** Its whole name there, which can also be that of a pull request. */
  readonly remoteRef: string;
}

/** A branch on a remote, as this repository knows it since the last fetch. */
export interface RemoteBranchFacts extends Followed {
  /** Its name there; the whole one when it is no branch. */
  readonly name: string;
  readonly commit: Sha;
}

/** Why a remote branch is not deleted along with a local one that follows it. */
export interface StayingFacts {
  /**
   * Set when it stays whatever is chosen: a branch follows the one it was made from until it is pushed, so
   * that another name, or the default branch of the remote, is the work of others.
   */
  readonly stays?:
    | 'other-name'
    | 'default-branch'
    /** Nothing here tells which branch is the default one there; a fetch of the remote does. */
    | 'default-unknown';
}

/** What changes for others when commits get other ids. */
export interface RewrittenFacts {
  /** The commits among them that a remote-tracking branch leads to, the newest first. */
  readonly pushed: readonly Sha[];
}

/** The settings that decide how a pull ends, as git gives them; missing when unset. */
export interface PullSettings {
  /** `branch.<name>.rebase`, or else `pull.rebase`. */
  readonly rebase?: string;
  /** Which of the two it is; set with `rebase`. */
  readonly rebaseFrom?: 'branch' | 'pull';
  /** `pull.ff`. */
  readonly fastForward?: string;
  /** Set when the branch follows several at once, which only `git pull` can merge. */
  readonly followsSeveral?: true;
}
