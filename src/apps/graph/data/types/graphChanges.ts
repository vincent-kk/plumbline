/** What git is in the middle of; the user has to end it. */
export type GraphOperation =
  | 'merge'
  | 'rebase'
  /** Patches from mail are applied. */
  | 'am'
  | 'cherry-pick'
  | 'revert'
  | 'bisect';

/** What is not committed yet in a worktree, for one row above the graph. */
export interface GraphChanges {
  /** The files that differ from `HEAD`, staged or not, those in conflict among them. */
  readonly changed: number;
  /** The files git does not track and does not ignore. */
  readonly untracked: number;
  /** The files in conflict; `changed` counts them too. */
  readonly conflicted: number;
  readonly operation?: GraphOperation;
  /** Set when git has a list of several commits to pick or to revert, which only a terminal begins and goes on with. */
  readonly isSeveral?: true;
}
