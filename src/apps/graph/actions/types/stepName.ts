/**
 * The names of the steps of a run, each unique within it. The page tells by them what was done before a step that did
 * not end well, so a step that is split or renamed is looked for there too.
 */
export type StepName =
  /** Changes this repository. */
  | 'local'
  /** Talks to a remote. */
  | 'remote'
  /** Makes what a later step needs. */
  | 'prepare'
  /** Asks a remote what it has, after it refused something or a fetch did not bring a branch. */
  | 'check'
  /** Removes the name here of a branch that its remote has no more. */
  | 'forget'
  /** Drops a stash after it was used. */
  | 'drop';
