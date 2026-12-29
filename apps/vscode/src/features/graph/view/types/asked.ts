import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageChoices, PageInputs } from '#vscode/features/graph/host';

/** Commits that become one, or one that stays by itself, the oldest first. */
export interface AskedGroup {
  readonly commits: readonly string[];
  readonly message?: string;
}

/** The new order of the last commits. */
export interface AskedOrder {
  readonly groups: readonly AskedGroup[];
  /** Those that lie between joined ones now and will lie above them. */
  readonly between: readonly string[];
}

/** A local branch that has the name of a remote one, to which the user wants to go. */
export interface Namesake {
  /** The whole name of the remote one. */
  readonly of: string;
  /** Its own whole name. */
  readonly ref: string;
  /** The whole name of what it follows; missing when that is nothing. */
  readonly follows?: string;
  /** It is checked out here. */
  readonly isCurrent?: true;
  /** The top level of another worktree that has it checked out. */
  readonly otherWorktree?: string;
}

type ById<Input> = Input extends { readonly row: number }
  ? Omit<Input, 'row'> & { readonly commit: string }
  : Input extends { readonly groups: unknown }
    ? AskedOrder
    : Input;

/** What only the page needs, for its questions; it does not go to the host. */
type OwnInput<N> = N extends 'switch-branch' | 'track-branch'
  ? { readonly namesake?: Namesake }
  : unknown;

/**
 * What each operation is asked with on the page: a commit by its id. A row is another commit as soon as
 * the graph is read again, so it is only found when the message is sent.
 */
export type AskedInputs = {
  readonly [N in OperationName]: ById<PageInputs[N]> & OwnInput<N>;
};

/** What the page itself does after an operation, which does not go to the host. */
export interface OwnChoice {
  readonly pullsAfter?: true;
}

/** What the user chooses for each operation on the page. */
export type AskedChoices = {
  readonly [N in OperationName]: PageChoices[N] &
    (N extends 'switch-branch' ? OwnChoice : unknown);
};

/** An operation with all that it is begun with. Each name has its own input, also where it can be any of them. */
export type AskedOperation<N extends OperationName = OperationName> = {
  readonly [K in N]: {
    readonly operation: K;
    readonly input: AskedInputs[K];
    /** What its question shows as chosen at first. */
    readonly choice?: AskedChoices[K];
  };
}[N];
