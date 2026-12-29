import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { Sha } from '@plumbline/core/tools/git';

/** An operation that needs nothing but its name. */
type None = Readonly<Record<never, never>>;

/** A commit that an operation is about. */
export interface AskedRow {
  /** Its row in the graph that the message names, from 0. */
  readonly row: number;
  /**
   * The id that the page holds for it. It is compared with that of the row and used for nothing else, so
   * that a page that is wrong reaches no other commit.
   */
  readonly commit: Sha;
}

/** A reference by its whole name, such as `refs/heads/main`. */
interface Ref {
  readonly ref: string;
}

/** A new name that the user wrote. */
interface Name {
  readonly name: string;
}

/** A remote by its name. */
interface Remote {
  readonly remote: string;
}

/** A message that the user wrote. */
interface Message {
  readonly message: string;
}

/** Commits that become one, or one that stays by itself. */
export interface RowGroup {
  /** In the order in which they are now, the oldest first. */
  readonly commits: readonly AskedRow[];
  /** The message of the joined commit; that of the preview when missing. */
  readonly message?: string;
}

/**
 * What each operation is asked with, in the words of the page. The host makes the input of
 * `graph/actions` of it.
 */
export interface PageInputs {
  /** A local branch. */
  readonly 'switch-branch': Ref;
  /** A remote branch, and the name of the local one. */
  readonly 'track-branch': Ref & Name;
  readonly 'check-out-commit': AskedRow;
  readonly 'create-branch': AskedRow & Name;
  readonly 'rename-branch': Ref & Name;
  readonly 'delete-branch': Ref;
  readonly 'delete-remote-branch': Ref;
  /** A remote branch that is gone on its remote, with the commit that the end of a pull told of it. */
  readonly 'forget-remote-branch': Ref & { readonly commit: Sha };
  readonly 'push-branch': Ref & Partial<Remote>;
  /** From all remotes without one. */
  readonly fetch: Partial<Remote>;
  readonly pull: None;
  readonly 'cherry-pick': AskedRow;
  readonly revert: AskedRow;
  /** A branch, a remote branch or a tag. */
  readonly merge: Ref;
  readonly rebase: Ref;
  readonly reset: AskedRow & { readonly mode: 'soft' | 'mixed' | 'hard' };
  readonly 'drop-commit': AskedRow;
  readonly 'create-tag': AskedRow & Name & Partial<Message>;
  readonly 'delete-tag': Ref;
  readonly 'push-tag': Ref & Remote;
  readonly 'delete-remote-tag': Ref & Remote;
  readonly 'push-stash': Partial<Message>;
  /** The row of the stash, since its name changes with the list. */
  readonly 'apply-stash': AskedRow;
  readonly 'drop-stash': AskedRow;
  readonly 'branch-from-stash': AskedRow & Name;
  readonly abort: None;
  readonly continue: None;
  /** The new order, the oldest first; it names every commit from the first that moves to the end. */
  readonly rewrite: { readonly groups: readonly RowGroup[] };
  /** The rewrite to take back, by the commit that `undo` told of. */
  readonly 'undo-rewrite': { readonly commit: Sha };
}

/** What the user chose for each operation. */
export type PageChoices = {
  readonly [N in OperationName]: Operations[N]['choice'];
};
