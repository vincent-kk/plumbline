/**
 * What the rows of the histories do. Each takes what a row names, and does nothing for a row that
 * is in no list any more.
 */
export interface HistoryActs {
  /** Fetches the rest of the history whose last row asks for it. */
  fetchRest(asked: unknown): Promise<void>;
  /** Opens what the commit did to the file. */
  openChange(asked: unknown): Promise<void>;
  /** Opens everything the commit changed. */
  openCommit(asked: unknown): Promise<void>;
  copyCommitId(asked: unknown): Promise<void>;
  /** Goes to the commit in the branch graph. */
  showInGraph(asked: unknown): Promise<void>;
  /** Opens the page of the pull request in the browser. */
  openPull(asked: unknown): Promise<void>;
}
