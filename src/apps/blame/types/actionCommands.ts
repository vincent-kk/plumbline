/** The ids of the commands on a line that the hover and the side bar link to. */
export interface ActionCommands {
  readonly openCommit: string;
  readonly copyCommitId: string;
  readonly openCommitOnGithub: string;
  readonly showInGraph: string;
  readonly previousChange: string;
  readonly fileHistory: string;
  /** Shows the hover again in another view; its argument is an `AskedView`. */
  readonly showHoverView: string;
}
