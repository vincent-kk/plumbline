import type { GraphChanges } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type {
  CommonFacts,
  CountedFacts,
  PullSettings,
  RemoteBranchFacts,
  RewrittenFacts,
  StayingFacts,
} from './facts';
import type { EndableOperation } from './endableOperation';
import type { RewritePlan } from './rewritePlan';

/** Nothing to choose, or nothing to tell. */
type None = Readonly<Record<never, never>>;

/** One operation: what it is asked with, what its confirmation tells and offers, what it gives. */
interface Operation<Input, Facts = None, Choice = None, Done = None> {
  readonly input: Input;
  readonly facts: CommonFacts & Facts;
  /** What the user may choose in the confirmation; whatever is missing is off. */
  readonly choice: Choice;
  readonly done: Done;
}

/** A commit that a branch, a tag or a stash led to before, for getting it back. */
interface Removed {
  readonly removed: Sha;
}
/** Where the present branch was, and where it is now. */
interface Moved {
  readonly before: Sha;
  readonly after: Sha;
  /** Other branches that moved with it; missing when there is none. */
  readonly others?: readonly MovedBranch[];
}

/** A branch that is somewhere else now. */
export interface MovedBranch {
  /** Its whole name. */
  readonly ref: string;
  readonly before: Sha;
  readonly after: Sha;
}

/** What one address of a remote did with one reference. */
export interface PushedRef {
  /** Without user information. */
  readonly address: string;
  /** The whole name on the remote. */
  readonly ref: string;
  readonly result: 'new' | 'updated' | 'overwritten' | 'deleted' | 'unchanged';
  /** The end that was written over; shortened when it was never fetched. */
  readonly before?: string;
}

interface Pushed {
  /** Every reference that was sent, tags that followed among them. */
  readonly pushed: readonly PushedRef[];
}
/** A remote that a branch was to be deleted on. */
interface GoneBefore {
  /** Set when the remote had no such branch any more, so that only its name here was removed. */
  readonly wasGoneOnRemote?: true;
}
/** A branch that the present one follows and that its remote has no more. */
export interface GoneBranch {
  /** Its whole name here. */
  readonly ref: string;
  /** Where that leads; missing when git removed the name by a setting of the user. */
  readonly commit?: Sha;
}
interface StillThere {
  /** The whole name here of what a branch follows, when its remote is known to have it. */
  readonly stillThere?: string;
}
interface Name {
  /** A name to make. */
  readonly name: string;
}
interface Commit {
  readonly commit: Sha;
}
interface Branch {
  /** The short name of a local branch. */
  readonly branch: string;
}
interface Tag {
  /** The short name of a tag. */
  readonly tag: string;
}
interface Stash {
  /** Its commit, which stays the same when its place in the list does not. */
  readonly stash: Sha;
}
interface StashPlace {
  /** The place in the list, 0 for the newest. */
  readonly index: number;
  readonly message: string;
}

/** Where `HEAD` was and where it is, each missing on a branch without a commit. */
type Went = Partial<Pick<Moved, 'before' | 'after'>>;

/** What git is in the middle of. */
interface PendingFacts {
  readonly operation: EndableOperation;
  readonly changes: GraphChanges;
}

/** Every operation by its name. */
export interface Operations {
  'switch-branch': Operation<Branch, Commit>;
  /** Makes a local branch that follows a remote one, and switches to it. */
  'track-branch': Operation<
    Name & {
      /** The whole name of the remote-tracking branch. */
      readonly remoteBranch: string;
    },
    Commit
  >;
  /** Leaves every branch. */
  'check-out-commit': Operation<
    Commit,
    {
      /** The local branches at the commit; switching to one of them keeps new commits. */
      readonly branches: readonly string[];
    }
  >;
  'create-branch': Operation<
    Name & Commit,
    /** Only when it is switched to. */
    None,
    { readonly switchesToIt?: boolean },
    { readonly isSwitched?: true }
  >;
  'rename-branch': Operation<
    Branch & Name,
    Commit & { readonly upstream?: RemoteBranchFacts }
  >;
  'delete-branch': Operation<
    Branch,
    Commit & {
      /** Whether the branch it follows, or else `HEAD`, has all its commits, as git asks. */
      readonly isMerged: boolean;
      /** Set when it is not, as far as git can tell in a shallow clone that ends before that. */
      readonly mayBeMerged?: true;
      readonly upstream?: RemoteBranchFacts & StayingFacts;
    },
    {
      readonly force?: boolean;
      /** Refused when `stays` is set. */
      readonly alsoOnRemote?: boolean;
    },
    Removed &
      Partial<Pushed> &
      GoneBefore & {
        /** Where it was there by the last fetch. */
        readonly removedOnRemote?: Sha;
      }
  >;
  'delete-remote-branch': Operation<
    { readonly remoteBranch: string },
    RemoteBranchFacts & {
      /** Whether it is the default one there; missing when nothing here tells which one is. */
      readonly isDefault?: boolean;
    },
    None,
    Pushed & Removed & GoneBefore
  >;
  'push-branch': Operation<
    Branch & {
      /** The one it follows, or else the only one, when missing. */
      readonly remote?: string;
    },
    Commit &
      CountedFacts & {
        /** Without a commit when it is new there or was never fetched. */
        readonly to: Pick<RemoteBranchFacts, 'name' | 'remote'> &
          Partial<Pick<RemoteBranchFacts, 'commit' | 'ref'>>;
        readonly followsIt: boolean;
        /** Whether git by itself would push there too, to a branch of the same name. */
        readonly isGitsPlace: boolean;
      },
    {
      readonly setsUpstream?: boolean;
      /** `lease` overwrites only what was known when it was previewed. */
      readonly force?: 'lease' | 'always';
    },
    Pushed & StillThere
  >;
  /** Removes the name here of a branch that its remote has no more, while it leads where the user was told. */
  'forget-remote-branch': Operation<
    { readonly remoteBranch: string; readonly commit: Sha },
    RemoteBranchFacts,
    None,
    Removed
  >;
  fetch: Operation<
    { readonly remote?: string },
    { readonly remotes: readonly string[] },
    None,
    StillThere & {
      /** Set when the present branch follows one that its remote has no more. */
      readonly gone?: GoneBranch;
    }
  >;
  pull: Operation<
    None,
    CountedFacts & {
      readonly from: RemoteBranchFacts;
      /** The address it comes from, without user information, for the title of a merge. */
      readonly address: string;
      /** Where the branch left the remote one, for a rebase after that was rewritten. */
      readonly forkPoint?: Sha;
      readonly settings: PullSettings;
      /** Whether `way` has to be chosen when both sides have new commits. */
      readonly needsWay: boolean;
      /** Whether it can end by a merge, by the settings or by what the user chooses. */
      readonly mayMerge: boolean;
      readonly changes: GraphChanges;
    },
    {
      /** Refused as `way-not-chosen` when it is missing and `needsWay` is set. */
      readonly way?: 'merge' | 'rebase';
    },
    Moved & {
      /** Set when the remote has no such branch any more, so that nothing was joined. */
      readonly gone?: GoneBranch;
    }
  >;
  'cherry-pick': Operation<Commit, None, None, Moved>;
  revert: Operation<Commit, None, None, Moved>;
  merge: Operation<
    {
      /** The whole name of a branch or a tag. */
      readonly ref: string;
    },
    Commit & CountedFacts,
    { readonly alwaysMakesCommit?: boolean },
    Moved
  >;
  rebase: Operation<
    { readonly ref: string },
    Commit &
      CountedFacts &
      RewrittenFacts & {
        /** The merges among the moved commits; git leaves them out unless a setting keeps them. */
        readonly merges: number;
      },
    None,
    Moved
  >;
  reset: Operation<
    Commit & { readonly mode: 'soft' | 'mixed' | 'hard' },
    { readonly changes: GraphChanges },
    None,
    Moved
  >;
  /** Takes one commit out of the present branch. */
  'drop-commit': Operation<
    Commit,
    RewrittenFacts & {
      readonly parent: Sha;
      /** How many commits after it are made again. */
      readonly later: number;
    },
    None,
    Moved
  >;
  'create-tag': Operation<Name & Commit & { readonly message?: string }>;
  'delete-tag': Operation<
    Tag,
    Commit & {
      /** The tag itself when it has a message, or else the commit. */
      readonly object: Sha;
    },
    None,
    Removed
  >;
  'push-tag': Operation<
    Tag & { readonly remote: string },
    Commit,
    None,
    Pushed
  >;
  /** Deletes a tag that is also here, and only while it is the same one there. */
  'delete-remote-tag': Operation<
    Tag & { readonly remote: string },
    Commit & { readonly object: Sha },
    None,
    Removed & Pushed
  >;
  'push-stash': Operation<
    { readonly message?: string },
    { readonly changes: GraphChanges },
    { readonly includesUntracked?: boolean }
  >;
  'apply-stash': Operation<
    Stash,
    StashPlace,
    { readonly dropsIt?: boolean },
    /** Set when it was dropped. */
    Partial<Removed>
  >;
  /**
   * Throws a stash away. git knows it by its place only, so that another one can go when a program
   * changes the list at the same moment: `removed` is what is really gone.
   */
  'drop-stash': Operation<Stash, StashPlace, None, Removed>;
  'branch-from-stash': Operation<Stash & Name, StashPlace, None, Removed>;
  /** Ends what git is in the middle of, and loses what was solved by then. */
  abort: Operation<
    None,
    PendingFacts & {
      /** The commit of changes that git put away for a merge. It forgets them before it brings them back. */
      readonly putAway?: Sha;
    },
    None,
    Went & {
      /** What git said of an abort that ended well, as that it did not go back since `HEAD` was moved. */
      readonly said?: string;
    }
  >;
  continue: Operation<
    None,
    PendingFacts & {
      /** Where the branch of a rebase was before it; `HEAD` is elsewhere by now. */
      readonly rebasedFrom?: Sha;
    },
    None,
    Went
  >;
  /** Joins and reorders commits of the present branch. */
  rewrite: Operation<
    { readonly plan: RewritePlan },
    RewrittenFacts & {
      /** The message to begin with for each group, in UTF-8. */
      readonly messages: readonly string[];
      /** The new commits get the signature of the user. */
      readonly isSigned: boolean;
      /** Commits that have a signature now and will have none, the oldest first. */
      readonly losingSignature: readonly Sha[];
      /** The hooks that a new commit would start in a terminal and that do not run here. */
      readonly skippedHooks: readonly string[];
    },
    None,
    Moved & {
      /** Commits that would have become empty in their new place. */
      readonly dropped: readonly Sha[];
    }
  >;
  /** Takes the last rewrite in this window back. */
  'undo-rewrite': Operation<
    {
      /** The commit that the rewrite made last; it is refused when another one is the last by now. */
      readonly made?: Sha;
    },
    Moved,
    None,
    Moved
  >;
}

export type OperationName = keyof Operations;
