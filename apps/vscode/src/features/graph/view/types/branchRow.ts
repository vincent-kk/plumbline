import type { HostMessage } from '#vscode/features/graph/host';

/** What was told of the branches. */
export type BranchesTold = Extract<HostMessage, { readonly kind: 'branches' }>;

/** One line of the list to choose from: a local branch with those of the remotes that are one with it, or a remote one alone. */
export interface BranchRow {
  /** The whole name by which the line is known, that of the local branch when it has one. */
  readonly id: string;
  /** The whole names of all that a press chooses, `id` among them. */
  readonly refs: readonly string[];
  /** As it is read: that of a remote one begins with the remote. */
  readonly name: string;
  /** The remotes that have the local branch at the same commit, and how it is read there. */
  readonly joined: readonly {
    readonly remote: string;
    readonly name: string;
  }[];
  readonly kind: 'current' | 'local' | 'remote';
}

/** What stands on top of the list for as long as it is open. */
export interface BranchesOnTop {
  /** The line of the branch that was checked out when it opened. */
  readonly current: string | undefined;
  /** The other lines that were chosen then. */
  readonly chosen: ReadonlySet<string>;
}

/** The lines as they stand in the list, with an edge between two groups. Each is in one of them. */
export interface BranchGroups {
  /** The one that is checked out and the chosen ones; empty when no other was chosen. */
  readonly top: readonly BranchRow[];
  readonly local: readonly BranchRow[];
  readonly remote: readonly BranchRow[];
}
