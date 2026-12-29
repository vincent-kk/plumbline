import type { Sha } from './gitRunner';

/** How a fast-forward is treated; git and the user's settings decide when it is missing. */
export type FastForward = 'allow' | 'never' | 'only';

/** Who wrote a commit, as `commit-tree` gets it. */
export interface CommitAuthor {
  readonly name: string;
  readonly email: string;
  /** Unix seconds and the zone, such as `1700000000 +0900`. */
  readonly date: string;
}

/** The operations git can have stopped in, that go on or end with one command. */
export type SequenceCommand = 'merge' | 'rebase' | 'cherry-pick' | 'revert';

/**
 * One call that changes a repository, by the name of its form. `name` is an existing short name
 * and `newName` one to make; `ref` is a whole reference name, and `id` a whole object id.
 */
export type WriteCall =
  | { readonly form: 'switch'; readonly name: string }
  | { readonly form: 'switch-detach'; readonly id: Sha }
  | {
      readonly form: 'switch-create';
      readonly newName: string;
      /** A commit, or the remote-tracking reference the branch follows then. */
      readonly start: { readonly id: Sha } | { readonly follows: string };
    }
  | {
      readonly form: 'branch-create';
      readonly newName: string;
      readonly id: Sha;
    }
  | {
      readonly form: 'branch-rename';
      readonly name: string;
      readonly newName: string;
    }
  | {
      readonly form: 'branch-delete';
      readonly name: string;
      readonly force: boolean;
    }
  | {
      readonly form: 'merge';
      readonly id: Sha;
      readonly message: string;
      readonly fastForward?: FastForward;
    }
  | {
      readonly form: 'rebase';
      /** The new base. */
      readonly onto: Sha;
      /** The commits after this one are moved. */
      readonly after: Sha;
      readonly keepsMerges?: boolean;
    }
  | {
      readonly form: 'reset';
      readonly mode: 'soft' | 'mixed' | 'hard';
      readonly id: Sha;
    }
  | { readonly form: 'cherry-pick' | 'revert'; readonly id: Sha }
  | {
      readonly form: 'sequence';
      readonly command: SequenceCommand;
      readonly action: 'abort' | 'continue';
    }
  | {
      readonly form: 'tag-create';
      readonly newName: string;
      readonly id: Sha;
      /** Makes an annotated tag. */
      readonly message?: string;
    }
  | { readonly form: 'tag-delete'; readonly name: string }
  | {
      readonly form: 'stash-push';
      readonly message?: string;
      readonly includesUntracked: boolean;
    }
  /** A stash is applied by its commit, since its place can change at any moment. */
  | { readonly form: 'stash-apply'; readonly id: Sha }
  /** git drops a stash by its place only, 0 for the newest. */
  | { readonly form: 'stash-drop'; readonly index: number }
  | {
      readonly form: 'stash-branch';
      readonly newName: string;
      readonly id: Sha;
    }
  /** Makes the index know the files again whose times changed and whose contents did not. */
  | { readonly form: 'refresh-index' }
  | {
      readonly form: 'move-branch';
      readonly ref: string;
      readonly to: Sha;
      /** Where the branch must be now; git refuses otherwise. */
      readonly from: Sha;
      /** What the reflog says. */
      readonly reason: string;
    }
  /** Removes the name here of a branch that its remote has no more. */
  | {
      readonly form: 'forget-remote-branch';
      readonly ref: string;
      /** Where it must be now; git refuses otherwise. */
      readonly expected: Sha;
    }
  | {
      readonly form: 'merge-trees';
      readonly base: Sha;
      readonly ours: Sha;
      readonly theirs: Sha;
    }
  | {
      readonly form: 'make-commit';
      readonly tree: Sha;
      readonly parents: readonly Sha[];
      readonly author: CommitAuthor;
      readonly message: Uint8Array;
      /** The encoding of `message` by git's name; UTF-8 when missing. */
      readonly encoding?: string;
      readonly isSigned: boolean;
    }
  | {
      readonly form: 'merge-title';
      readonly id: Sha;
      /** What is merged; a branch when missing. */
      readonly of?: 'branch' | 'remote-tracking branch' | 'tag' | 'reference';
      /** Its short name, with the remote for a remote-tracking branch; the whole one of another reference. */
      readonly name: string;
      /** The address it came from, without credentials; missing for a local branch. */
      readonly address?: string;
    }
  | { readonly form: 'fetch'; readonly remote?: string }
  | { readonly form: 'fetch-told'; readonly remote: string }
  /** Asks a remote for one reference of any folder, with the sign-in of the user. It changes nothing. */
  | {
      readonly form: 'remote-ref';
      readonly remote: string;
      readonly ref: string;
    }
  | {
      readonly form: 'push';
      readonly remote: string;
      readonly from: string;
      readonly to: string;
      readonly setsUpstream?: boolean;
      /** Overwrites the remote reference only while it is at `expected`, or whatever it is. */
      readonly force?: { readonly expected: Sha } | 'always';
    }
  | {
      readonly form: 'push-delete';
      readonly remote: string;
      readonly ref: string;
      readonly expected?: Sha;
    };
