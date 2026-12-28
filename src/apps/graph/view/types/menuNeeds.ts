import type { OperationName } from '@apps/graph/actions';
import type { NameOf } from './nameOf';
import type { RefLabel } from './refLabel';

/** What a menu was opened on. */
export interface Target {
  /** The id of the commit, or that of the stash. */
  readonly commit: string;
  /** The whole name of the reference; empty for a commit. */
  readonly ref: string;
  /** The remote that a branch is on or that a tag goes to. */
  readonly remote: string;
}

/** What the menus know and do. */
export interface MenuNeeds {
  /** The name of the current branch, or `HEAD`. */
  readonly current: string;
  readonly ask: (operation: OperationName, target: Target) => void;
  readonly copy: (text: string) => void;
}

/** Comparing two commits, which are picked one after the other. */
export interface CompareNeeds {
  /** The id of the one that was picked first. */
  readonly marked?: string;
  readonly onMark: (id: string) => void;
  /** Compares a commit with the one that was picked first when the menu was opened. */
  readonly onCompare: (id: string, marked: string) => void;
  readonly nameOf: NameOf;
}

/** A row that a menu is opened on. */
export interface MenuRow {
  readonly id: string;
  /** Missing until it was read. */
  readonly subject?: string;
  /** The number of its pull request, once that is known. */
  readonly pull?: number;
  readonly labels: readonly RefLabel[];
  readonly isOwn: boolean;
  readonly isStash: boolean;
}
