/** One line about a pull request. */
export interface PullRow {
  /** The name of a codicon. */
  readonly icon: string;
  /** A text of the constants, with a number at most. */
  readonly text: string;
  /** What follows it; it may hold the name of a host. */
  readonly detail?: string;
}
