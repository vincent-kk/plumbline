/** Why the host did nothing with a message that it could read. */
export const HOST_REFUSAL = {
  /** It is about rows of a graph that another one has replaced. */
  staleGraph: 'stale-graph',
  /** A row, a reference, a remote, a repository or a place in a list was not told to the page. */
  notShown: 'not-shown',
  /** Another commit was looked for since, of which alone the filters are cleared. */
  overtaken: 'overtaken',
  /** The preview was used, is not the last one, or is of another operation. */
  noPreview: 'no-preview',
  /** The choice forces something, or deletes on a remote, where the facts give no cause for it. */
  wrongChoice: 'wrong-choice',
  /** The run ended long ago, is at another step, or has nothing of what is asked for. */
  noRun: 'no-run',
  /** The command cannot be written for the shell of the user. */
  noShellForm: 'no-shell-form',
  /** git failed while it was read for this message. */
  readFailed: 'read-failed',
} as const;
