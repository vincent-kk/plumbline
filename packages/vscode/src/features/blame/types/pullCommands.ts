/** The commands about pull requests that the lenses run. */
export interface PullCommands {
  readonly signIn: string;
  readonly lookUp: string;
  /** Opens the page of the line's pull request; a code lens runs it. */
  readonly openPull: string;
  /** Opens the reviewer for the pull request of its argument; `Commit Details` runs it. */
  readonly reviewPull: string;
}
