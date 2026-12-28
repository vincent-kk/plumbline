import type { GraphOrder } from '@apps/graph/data';

/** The filters, which are kept for each repository (card `gv-3`). */
export interface GraphFilters {
  /** Hides branches whose last commit is older than `inactiveDays`. */
  readonly hidesInactive: boolean;
  readonly hidesLocal: boolean;
  readonly hidesRemote: boolean;
  /** From 1 to 3650. */
  readonly inactiveDays: number;
}

/** The columns beside the graph; one choice of the user for every repository. The descriptions take what the others leave. */
export interface GraphColumns {
  /** Whether each of them is shown. */
  readonly date: boolean;
  readonly author: boolean;
  readonly commit: boolean;
  /** Of the pull requests. While it is hidden, GitHub is asked about no row. */
  readonly pull: boolean;
  /** The widths that the user chose, in pixels; missing for the first one. */
  readonly dateWidth?: number;
  readonly authorWidth?: number;
  readonly pullWidth?: number;
}

/** What else decides which rows there are, for the opened view only. */
export interface GraphForm {
  readonly order: GraphOrder;
  /** Follows only the first parent of each commit. */
  readonly firstParentOnly: boolean;
  readonly hidesTags: boolean;
  readonly hidesStashes: boolean;
  /** Whole names of the only branches to show, whatever the filters say; empty for no such choice. */
  readonly onlyBranches: readonly string[];
  /** Remotes whose branches are hidden. */
  readonly hiddenRemotes: readonly string[];
}
